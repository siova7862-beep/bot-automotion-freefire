export type ActionResult<T> = ({ ok: true } & T) | { ok: false; error: string };

/** Executa a ação e converte erros em mensagem amigável (sem vazar detalhes). */
export async function runSafe<T extends object>(fn: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return { ...(await fn()), ok: true } as ActionResult<T>;
  } catch (error) {
    const message =
      error instanceof Error && error.name === "SafeError"
        ? error.message
        : "Não foi possível concluir agora. Tente novamente.";
    if (!(error instanceof Error) || error.name !== "SafeError") console.error(error);
    return { ok: false, error: message };
  }
}
