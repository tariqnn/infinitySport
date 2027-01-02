import { APP_STORE, GOOGLE_PLAY } from "./words";

export function StoreLinks() {
  return (
    <div className="ih-stores" dir="ltr">
      <a href={APP_STORE} target="_blank" rel="noopener noreferrer"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M17.05 12.54c-.03-2.7 2.2-4 2.3-4.06-1.25-1.83-3.2-2.08-3.9-2.11-1.65-.17-3.23.98-4.07.98-.85 0-2.14-.96-3.52-.93-1.8.03-3.48 1.06-4.41 2.67-1.9 3.28-.48 8.12 1.35 10.77.9 1.3 1.96 2.76 3.35 2.7 1.35-.05 1.86-.87 3.5-.87 1.62 0 2.08.87 3.5.84 1.46-.02 2.38-1.32 3.26-2.62 1.04-1.5 1.46-2.96 1.48-3.04-.03-.01-2.82-1.08-2.84-4.33zM14.4 4.6c.74-.9 1.24-2.15 1.1-3.4-1.06.05-2.36.71-3.12 1.6-.68.79-1.28 2.07-1.12 3.28 1.19.1 2.4-.6 3.14-1.48z" /></svg>App Store</a>
      <a href={GOOGLE_PLAY} target="_blank" rel="noopener noreferrer"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#00a0ff" d="M3.6 2.2c-.3.3-.4.7-.4 1.3v17c0 .6.1 1 .4 1.3l9.5-9.8z" /><path fill="#ffce00" d="m16.4 8.8-3.3 3.2 3.3 3.2 4-2.2c1.1-.6 1.1-1.5 0-2.1z" /><path fill="#ff3a44" d="M3.6 21.8c.4.4 1 .4 1.7 0l11.1-6.6-3.3-3.2z" /><path fill="#00d26a" d="M3.6 2.2c.4-.4 1-.4 1.7 0l11.1 6.6-3.3 3.2z" /></svg>Google Play</a>
    </div>
  );
}
