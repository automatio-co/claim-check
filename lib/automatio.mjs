// Automatio runs the GPT model with web search and page reading, and reads the pages for the second look.

const REASONS = {
  401: "The API key is wrong or was deleted.",
  402: "No credits are left, or the key has reached its limit.",
  403: 'The key needs "Agent runs" and the tool "Read a web page".',
  429: "Too many calls in a short time, or the key has reached its limit for today.",
};

export function automatio({ apiKey, readKey = apiKey, model, baseUrl = "https://automatio.ai/api/v1", pause = 4000, limit = 10 * 60_000 }) {
  async function call(path, body, key = apiKey) {
    const response = await fetch(baseUrl + path, {
      method: body ? "POST" : "GET",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", "User-Agent": "claim-check" },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(90_000),
    });
    const answer = await response.json().catch(() => ({}));
    if (!response.ok) {
      const said = typeof answer.error === "string" ? answer.error : "";
      throw Object.assign(new Error(REASONS[response.status] || said || `Automatio answered with ${response.status}.`), { status: response.status });
    }
    return answer;
  }

  return {
    async ask(goal) {
      const { jobId } = await call("/agent", { goal, model, idempotencyKey: `claim-check-${crypto.randomUUID()}` });
      const until = Date.now() + limit;
      while (Date.now() < until) {
        await new Promise((done) => setTimeout(done, pause));
        let task;
        try {
          task = await call(`/agent/${jobId}`);
        } catch (error) {
          if (error.status && error.status < 500 && error.status !== 429) throw error;
          continue; // a short outage: the task goes on, so look again
        }
        if (task.status === "completed") return { text: task.result, credits: task.creditsSpent };
        if (task.status !== "running") throw new Error(`The task ended as ${task.status}.`);
      }
      throw new Error("The model took longer than ten minutes.");
    },
    async read(url) {
      return (await call("/tools/web_read_url", { url }, readKey)).data?.content ?? "";
    },
  };
}
