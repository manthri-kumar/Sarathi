import { readReply } from "./chatTransport";

const fakeResponse = (read) => ({
  ok: true,
  headers: { get: () => "application/x-ndjson; charset=utf-8" },
  body: { getReader: () => ({ read, cancel: async () => {}, releaseLock() {} }) },
});

test("multilingual deltas render while the final reply is still pending", async () => {
  const encoder = new TextEncoder();
  const first = encoder.encode('{"delta":"తిరుపతి"}\n{"delta":" यात्रा"}\r\n');
  let finish;
  const waiting = new Promise(resolve => { finish = resolve; });
  const read = jest.fn()
    .mockResolvedValueOnce({ value: first.slice(0, 13) })
    .mockResolvedValueOnce({ value: first.slice(13) })
    .mockReturnValueOnce(waiting);
  const parts = [];
  const started = new Promise(resolve => {
    const result = readReply(fakeResponse(read), text => {
      parts.push(text);
      if (parts.length === 2) resolve({ result });
    }, new AbortController().signal);
  });
  const { result } = await started;
  expect(parts.join("")).toEqual("తిరుపతి यात्रा");
  finish({ value: encoder.encode('{"done":true,"response":{"reply":"Final"}}\n') });
  await expect(result).resolves.toEqual({ reply: "Final" });
});

test("EOF during streaming cannot count as a completed reply", async () => {
  const read = jest.fn()
    .mockResolvedValueOnce({ value: new TextEncoder().encode('{"delta":"incomplete"}\n') })
    .mockResolvedValueOnce({ done: true });
  await expect(readReply(fakeResponse(read), jest.fn(), new AbortController().signal)).rejects.toThrow("interrupted");
});
