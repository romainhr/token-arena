import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import { SessionMetric, UsageProvider } from "./types";

/**
 * Lee tokens REALES de Claude Code.
 *
 * Claude Code escribe transcripts en `~/.claude/projects/<ruta-codificada>/<sessionId>.jsonl`.
 * Cada línea es un objeto JSON; los mensajes del asistente incluyen `message.usage`
 * con conteos de tokens. Solo leemos esos conteos y timestamps — nunca el contenido.
 */
export class ClaudeCodeProvider implements UsageProvider {
  readonly id = "claude-code" as const;
  readonly coefficient = 1; // referencia de normalización

  private readonly projectsDir: string;

  constructor(projectsDir?: string) {
    this.projectsDir = projectsDir ?? path.join(os.homedir(), ".claude", "projects");
  }

  async isAvailable(): Promise<boolean> {
    try {
      const stat = await fs.promises.stat(this.projectsDir);
      return stat.isDirectory();
    } catch {
      return false;
    }
  }

  async poll(): Promise<SessionMetric[]> {
    if (!(await this.isAvailable())) {
      return [];
    }
    const files = await this.findTranscripts(this.projectsDir);
    const metrics: SessionMetric[] = [];
    for (const file of files) {
      const metric = await this.parseTranscript(file).catch(() => null);
      if (metric) {
        metrics.push(metric);
      }
    }
    return metrics;
  }

  /** Recorre recursivamente buscando archivos .jsonl. */
  private async findTranscripts(dir: string): Promise<string[]> {
    const out: string[] = [];
    let entries: fs.Dirent[];
    try {
      entries = await fs.promises.readdir(dir, { withFileTypes: true });
    } catch {
      return out;
    }
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        out.push(...(await this.findTranscripts(full)));
      } else if (entry.isFile() && entry.name.endsWith(".jsonl")) {
        out.push(full);
      }
    }
    return out;
  }

  /**
   * Agrega un transcript a un SessionMetric. Tolerante a líneas malformadas
   * y a variaciones del esquema (distintos campos de usage).
   */
  private async parseTranscript(file: string): Promise<SessionMetric | null> {
    const raw = await fs.promises.readFile(file, "utf8");
    const lines = raw.split(/\r?\n/);

    let inputTokens = 0;
    let outputTokens = 0;
    let messageCount = 0;
    let firstEventAt = Number.POSITIVE_INFINITY;
    let lastEventAt = 0;
    let lastDateIso: string | null = null;

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) {
        continue;
      }
      let obj: any;
      try {
        obj = JSON.parse(trimmed);
      } catch {
        continue;
      }

      const usage = obj?.message?.usage ?? obj?.usage;
      if (usage) {
        inputTokens +=
          (usage.input_tokens ?? 0) +
          (usage.cache_creation_input_tokens ?? 0) +
          (usage.cache_read_input_tokens ?? 0);
        outputTokens += usage.output_tokens ?? 0;
        messageCount += 1;
      }

      const ts = obj?.timestamp ?? obj?.message?.timestamp;
      if (typeof ts === "string") {
        const ms = Date.parse(ts);
        if (!Number.isNaN(ms)) {
          firstEventAt = Math.min(firstEventAt, ms);
          lastEventAt = Math.max(lastEventAt, ms);
          lastDateIso = ts;
        }
      }
    }

    if (messageCount === 0) {
      return null;
    }

    const sessionId = path.basename(file, ".jsonl");
    const dateSource = lastDateIso ? new Date(lastDateIso) : new Date(lastEventAt);

    return {
      sessionId,
      tool: this.id,
      date: toLocalDate(dateSource),
      inputTokens,
      outputTokens,
      messageCount,
      firstEventAt: Number.isFinite(firstEventAt) ? firstEventAt : lastEventAt,
      lastEventAt,
    };
  }
}

/** Devuelve YYYY-MM-DD en zona local. */
function toLocalDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}
