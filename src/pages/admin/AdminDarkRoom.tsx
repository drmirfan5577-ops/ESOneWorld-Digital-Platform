import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Camera, LockKeyhole, Mic, Radio, ShieldCheck, Video } from "lucide-react";

type Provider = {
  name: string;
  fields: string[];
  docs: string;
  kinds: string;
};

const providers: Provider[] = [
  { name: "Agora", fields: ["App ID", "App Certificate", "Customer ID", "Customer Secret"], docs: "https://docs.agora.io/", kinds: "Audio/video calls, interactive live streaming, voice" },
  { name: "100ms", fields: ["Access Key", "App Secret", "Management Token"], docs: "https://www.100ms.live/docs", kinds: "Audio/video rooms, live streaming" },
  { name: "Daily", fields: ["API Key", "Domain"], docs: "https://docs.daily.co/", kinds: "Audio/video calls, live streaming" },
  { name: "LiveKit", fields: ["API Key", "API Secret", "WebSocket URL"], docs: "https://docs.livekit.io/", kinds: "Audio/video, real-time streaming" },
  { name: "Vonage Video", fields: ["Application ID", "Private Key", "API Key", "API Secret"], docs: "https://developer.vonage.com/en/video/overview", kinds: "Audio/video calls, broadcasts" },
  { name: "Twilio Video", fields: ["Account SID", "API Key SID", "API Key Secret"], docs: "https://www.twilio.com/docs/video", kinds: "Audio/video rooms, recordings" },
  { name: "Cloudflare Calls", fields: ["Account ID", "App ID", "App Secret"], docs: "https://developers.cloudflare.com/realtime/", kinds: "Real-time audio/video, streaming infrastructure" },
];

const STORAGE_KEY = "esoneworld-admin-provider-settings-v1";
const ADMIN_HASH_KEY = "esoneworld-admin-password-hash-v1";
const SESSION_KEY = "esoneworld-admin-session-v1";

type Settings = Record<string, Record<string, string>>;

function readSettings(): Settings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) as Settings : {};
  } catch {
    return {};
  }
}

async function hashPassword(value: string) {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export default function AdminDarkRoom() {
  const [unlocked, setUnlocked] = useState(() => sessionStorage.getItem(SESSION_KEY) === "unlocked");
  const [password, setPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [settings, setSettings] = useState<Settings>(readSettings);
  const [message, setMessage] = useState("");
  const [mediaStatus, setMediaStatus] = useState("Not tested");
  const [busy, setBusy] = useState(false);
  const [activeProvider, setActiveProvider] = useState("Agora");
  const [stream, setStream] = useState<MediaStream | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const currentProvider = useMemo(() => providers.find((provider) => provider.name === activeProvider) ?? providers[0], [activeProvider]);

  useEffect(() => () => stream?.getTracks().forEach((track) => track.stop()), [stream]);
  useEffect(() => {
    if (videoRef.current) videoRef.current.srcObject = stream;
  }, [stream]);

  async function unlock(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    if (!password) return setMessage("Enter the admin password.");
    const existingHash = localStorage.getItem(ADMIN_HASH_KEY);
    if (!existingHash) {
      if (password !== "@1122#AaA#") return setMessage("First-use password is incorrect.");
      const nextHash = await hashPassword(password);
      localStorage.setItem(ADMIN_HASH_KEY, nextHash);
      sessionStorage.setItem(SESSION_KEY, "unlocked");
      setUnlocked(true);
      setPassword("");
      setMessage("Admin access enabled. Replace the initial password below.");
      return;
    }
    if (await hashPassword(password) !== existingHash) return setMessage("Password is incorrect.");
    sessionStorage.setItem(SESSION_KEY, "unlocked");
    setUnlocked(true);
    setPassword("");
  }

  async function changePassword(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (newPassword.length < 12) return setMessage("Use at least 12 characters for the replacement password.");
    localStorage.setItem(ADMIN_HASH_KEY, await hashPassword(newPassword));
    setNewPassword("");
    setMessage("Admin password replaced on this browser.");
  }

  function saveSetting(provider: string, field: string, value: string) {
    const updated = { ...settings, [provider]: { ...settings[provider], [field]: value } };
    setSettings(updated);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    setMessage(`${provider} settings saved locally. Configure a secure server-side token service before enabling production calls.`);
  }

  async function testMedia(kind: "audio" | "video") {
    if (!navigator.mediaDevices?.getUserMedia) {
      setMediaStatus("Unavailable: use HTTPS or localhost and a supported browser.");
      return;
    }
    setBusy(true);
    setMediaStatus("Requesting browser permission…");
    try {
      stream?.getTracks().forEach((track) => track.stop());
      const result = await navigator.mediaDevices.getUserMedia({ audio: true, video: kind === "video" });
      setStream(result);
      setMediaStatus(`${kind === "audio" ? "Microphone" : "Camera and microphone"} permission and local capture are working. This is not a remote call.`);
    } catch (error) {
      setMediaStatus(error instanceof Error ? `Media test failed: ${error.message}` : "Media test failed.");
    } finally {
      setBusy(false);
    }
  }

  function stopMedia() {
    stream?.getTracks().forEach((track) => track.stop());
    setStream(null);
    setMediaStatus("Local media stopped.");
  }

  if (!unlocked) return (
    <main className="mx-auto flex min-h-screen max-w-lg items-center px-5 py-12">
      <section className="w-full rounded-2xl border bg-card p-7 shadow-sm">
        <Link to="/" className="mb-8 inline-flex items-center gap-2 text-sm text-muted-foreground"><ArrowLeft size={16} /> Back to platform</Link>
        <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary"><LockKeyhole /></div>
        <h1 className="text-2xl font-semibold">Admin dark room</h1>
        <p className="mt-2 text-sm text-muted-foreground">Private configuration workspace. The initial password is accepted only for first-time setup on this browser; replace it immediately.</p>
        <form onSubmit={unlock} className="mt-6 space-y-4">
          <label className="block text-sm font-medium">Admin password<input autoComplete="current-password" type="password" value={password} onChange={(event) => setPassword(event.target.value)} className="mt-2 w-full rounded-lg border bg-background px-3 py-2" /></label>
          <button className="w-full rounded-lg bg-primary px-4 py-2.5 font-medium text-primary-foreground">Unlock admin</button>
        </form>
        {message && <p role="status" className="mt-4 text-sm text-muted-foreground">{message}</p>}
        <p className="mt-5 text-xs text-muted-foreground">Browser-only access control is not a production security boundary. Protect admin routes and secrets with server-side authentication and authorization.</p>
      </section>
    </main>
  );

  return (
    <main className="mx-auto min-h-screen max-w-6xl px-5 py-8">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b pb-6">
        <div><Link to="/" className="mb-3 inline-flex items-center gap-2 text-sm text-muted-foreground"><ArrowLeft size={16} /> Platform</Link><h1 className="text-3xl font-semibold">Admin dark room</h1><p className="mt-1 text-sm text-muted-foreground">Provider configuration, media permissions, and operational readiness.</p></div>
        <button onClick={() => { sessionStorage.removeItem(SESSION_KEY); setUnlocked(false); }} className="rounded-lg border px-4 py-2 text-sm">Lock panel</button>
      </header>

      <section className="mt-7 rounded-xl border bg-card p-5">
        <h2 className="flex items-center gap-2 text-lg font-semibold"><ShieldCheck size={19} /> Replaceable admin password</h2>
        <p className="mt-1 text-sm text-muted-foreground">The password is masked and stored as a browser-local hash. It is not synchronized across devices.</p>
        <form onSubmit={changePassword} className="mt-4 flex flex-wrap gap-3"><input aria-label="New admin password" type="password" autoComplete="new-password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} placeholder="New password (12+ characters)" className="min-w-64 flex-1 rounded-lg border bg-background px-3 py-2" /><button className="rounded-lg bg-primary px-4 py-2 font-medium text-primary-foreground">Replace password</button></form>
      </section>

      <section className="mt-6 grid gap-6 lg:grid-cols-[250px_1fr]">
        <nav aria-label="Streaming providers" className="flex gap-2 overflow-x-auto lg:flex-col">{providers.map((provider) => <button key={provider.name} onClick={() => setActiveProvider(provider.name)} className={`shrink-0 rounded-lg border px-4 py-3 text-left text-sm ${activeProvider === provider.name ? "border-primary bg-primary/5 font-semibold" : "bg-card"}`}>{provider.name}{provider.name === "Agora" && <span className="ml-2 text-xs text-primary">Priority</span>}</button>)}</nav>
        <article className="rounded-xl border bg-card p-5">
          <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-xl font-semibold">{currentProvider.name} integration</h2><p className="mt-1 text-sm text-muted-foreground">{currentProvider.kinds}</p></div><a href={currentProvider.docs} target="_blank" rel="noreferrer" className="text-sm text-primary underline">Provider documentation</a></div>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">{currentProvider.fields.map((field) => <label key={field} className="text-sm font-medium">{field}<input type="password" autoComplete="new-password" value={settings[currentProvider.name]?.[field] ?? ""} onChange={(event) => saveSetting(currentProvider.name, field, event.target.value)} placeholder={`Paste ${field}`} className="mt-2 w-full rounded-lg border bg-background px-3 py-2" /><span className="mt-1 block text-xs text-muted-foreground">{settings[currentProvider.name]?.[field] ? "•••••••• saved locally" : "Not configured"}</span></label>)}</div>
          <aside className="mt-5 rounded-lg bg-muted p-4 text-sm"><strong>Operational status: credentials saved locally; provider connection not verified.</strong><p className="mt-1 text-muted-foreground">Pasting credentials cannot safely activate calling by itself. Production sessions require a backend that stores secrets, issues short-lived provider tokens, and authorizes rooms. Never expose an App Certificate or API secret in browser code.</p></aside>
          <div className="mt-4 flex flex-wrap gap-3"><a href={currentProvider.docs} target="_blank" rel="noreferrer" className="rounded-lg border px-4 py-2 text-sm">Setup guide</a><span className="self-center text-xs text-muted-foreground">Client SDK and server token service must be deployed separately.</span></div>
        </article>
      </section>

      <section className="mt-6 rounded-xl border bg-card p-5">
        <h2 className="text-lg font-semibold">Browser device readiness</h2><p className="mt-1 text-sm text-muted-foreground">These checks verify local browser permissions only; they do not connect another participant or create a stream.</p>
        <div className="mt-4 flex flex-wrap gap-3"><button disabled={busy} onClick={() => void testMedia("audio")} className="inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-sm disabled:opacity-50"><Mic size={16} /> Test microphone</button><button disabled={busy} onClick={() => void testMedia("video")} className="inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-sm disabled:opacity-50"><Camera size={16} /> Test camera</button><button onClick={stopMedia} className="rounded-lg border px-4 py-2 text-sm">Stop devices</button></div>
        {stream && <video ref={videoRef} autoPlay muted playsInline className="mt-4 max-h-72 rounded-lg bg-black" />}
        <p role="status" className="mt-3 text-sm" aria-live="polite">{mediaStatus}</p>
        <div className="mt-5 grid gap-3 sm:grid-cols-3">{[[Radio, "Live streaming", "Backend and provider broadcast integration required."], [Video, "Audio/video calls", "Room signaling and short-lived access tokens required."], [Mic, "Voice messaging", "Authenticated recording upload and storage required."]].map(([Icon, title, detail]) => <div key={String(title)} className="rounded-lg border p-4"><p className="flex items-center gap-2 font-medium"><Icon size={16} />{String(title)}</p><p className="mt-1 text-xs text-muted-foreground">{String(detail)}</p><p className="mt-2 text-xs font-medium text-amber-700">Not operational until backend is connected</p></div>)}</div>
      </section>
      {message && <p role="status" className="mt-5 rounded-lg bg-muted p-3 text-sm">{message}</p>}
      <footer className="mt-8 border-t pt-4 text-xs text-muted-foreground">Local configuration is for setup only. Use a secured backend/secret manager before production and do not store credentials in shared browsers.</footer>
    </main>
  );
}
