import { pipeline } from '@huggingface/transformers';

type Message = { role: 'system' | 'user' | 'assistant'; content: string };
let generator: any = null;

self.onmessage = async (event: MessageEvent<{ messages: Message[] }>) => {
  try {
    if (!generator) {
      self.postMessage({ type: 'status', text: 'Loading the local model. The first download may take several minutes.' });
      const options = { dtype: 'q4' as const, progress_callback: (progress: { status?: string; file?: string; progress?: number }) => {
        if (progress.status === 'progress' && progress.file && typeof progress.progress === 'number') {
          self.postMessage({ type: 'progress', file: progress.file, percent: Math.round(progress.progress) });
        }
      } };
      try {
        generator = await pipeline('text-generation', 'onnx-community/Qwen2.5-0.5B-Instruct', { ...options, device: 'webgpu' });
      } catch {
        self.postMessage({ type: 'status', text: 'Using the device CPU. This can be slower.' });
        generator = await pipeline('text-generation', 'onnx-community/Qwen2.5-0.5B-Instruct', { ...options, device: 'wasm' });
      }
    }
    self.postMessage({ type: 'status', text: 'Thinking…' });
    const output = await (generator as any)(event.data.messages, { max_new_tokens: 180, do_sample: false, return_full_text: false });
    const generated = output?.[0]?.generated_text;
    const text = typeof generated === 'string' ? generated : generated?.at?.(-1)?.content;
    if (!text?.trim()) throw new Error('The model returned an empty answer.');
    self.postMessage({ type: 'answer', text: text.trim() });
  } catch (error) {
    generator = null;
    self.postMessage({ type: 'error', text: error instanceof Error ? error.message : 'The local model could not start.' });
  }
};
