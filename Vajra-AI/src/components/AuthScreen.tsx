import { FormEvent, useState } from "react";
import {
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
} from "firebase/auth";
import { auth, googleProvider } from "../lib/firebase";

type AuthMode = "login" | "signup" | "reset";

function friendlyError(error: unknown) {
  const code = (error as { code?: string })?.code;
  const messages: Record<string, string> = {
    "auth/invalid-email": "Please enter a valid email address.",
    "auth/user-not-found": "No account found with this email. Create an account first.",
    "auth/wrong-password": "Incorrect email or password.",
    "auth/invalid-credential": "Incorrect email or password.",
    "auth/email-already-in-use": "An account with this email already exists. Please sign in.",
    "auth/weak-password": "Use a password with at least 6 characters.",
    "auth/popup-closed-by-user": "Google sign-in was cancelled. Please try again.",
    "auth/popup-blocked": "Your browser blocked the Google sign-in popup. Allow popups and try again.",
    "auth/unauthorized-domain": "This domain is not authorized in Firebase. Add it in Authentication → Settings → Authorized domains.",
    "auth/too-many-requests": "Too many attempts. Please wait a little and try again.",
    "auth/network-request-failed": "Network error. Check your internet connection and try again.",
  };
  return messages[code || ""] || (error instanceof Error ? error.message : "Sign-in failed. Please try again.");
}

export default function AuthScreen() {
  const [mode, setMode] = useState<AuthMode>("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const runGoogleLogin = async () => {
    setError(""); setNotice(""); setBusy(true);
    try { await signInWithPopup(auth, googleProvider); }
    catch (e) { setError(friendlyError(e)); }
    finally { setBusy(false); }
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault(); setError(""); setNotice(""); setBusy(true);
    try {
      if (mode === "reset") {
        if (!email.trim()) throw new Error("Enter your email address first.");
        await sendPasswordResetEmail(auth, email.trim());
        setNotice("Password reset link sent. Check your inbox.");
      } else if (mode === "signup") {
        if (password.length < 6) throw new Error("Use a password with at least 6 characters.");
        const credential = await createUserWithEmailAndPassword(auth, email.trim(), password);
        if (name.trim()) await updateProfile(credential.user, { displayName: name.trim() });
      } else {
        await signInWithEmailAndPassword(auth, email.trim(), password);
      }
    } catch (e) { setError(friendlyError(e)); }
    finally { setBusy(false); }
  };

  return (
    <main className="login-page">
      <section className="login-card" aria-label="Vajra AI account access">
        <div className="login-logo">V</div>
        <h1>{mode === "signup" ? "Create your account" : mode === "reset" ? "Reset password" : "Welcome to Vajra AI"}</h1>
        <p className="login-subtitle">{mode === "signup" ? "Create an account to start using your AI assistant." : mode === "reset" ? "We’ll email you a secure password reset link." : "Sign in to continue to your personal AI workspace."}</p>
        {mode !== "reset" && <button className="google-button" type="button" onClick={runGoogleLogin} disabled={busy}>
          <span className="google-g">G</span> Continue with Google
        </button>}
        {mode !== "reset" && <div className="login-divider"><span>OR CONTINUE WITH EMAIL</span></div>}
        <form onSubmit={submit}>
          {mode === "signup" && <div className="form-group"><label htmlFor="display-name">Name</label><input id="display-name" autoComplete="name" value={name} onChange={e => setName(e.target.value)} placeholder="Your name" /></div>}
          <div className="form-group"><label htmlFor="auth-email">Email address</label><input id="auth-email" type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} placeholder="you@example.com" /></div>
          {mode !== "reset" && <div className="form-group"><label htmlFor="auth-password">Password</label><input id="auth-password" type="password" autoComplete={mode === "signup" ? "new-password" : "current-password"} minLength={6} required value={password} onChange={e => setPassword(e.target.value)} placeholder="At least 6 characters" /></div>}
          {error && <div className="login-error" role="alert">{error}</div>}
          {notice && <div className="login-notice" role="status">{notice}</div>}
          <button className="email-button" type="submit" disabled={busy}>{busy ? "Please wait…" : mode === "signup" ? "Create account" : mode === "reset" ? "Send reset link" : "Sign in"}</button>
        </form>
        <div className="login-switch">
          {mode === "login" ? <><button type="button" onClick={() => { setMode("reset"); setError(""); setNotice(""); }}>Forgot password?</button><span>·</span><span>New here?</span><button type="button" onClick={() => { setMode("signup"); setError(""); setNotice(""); }}>Create account</button></> : <><span>Already have an account?</span><button type="button" onClick={() => { setMode("login"); setError(""); setNotice(""); }}>Sign in</button></>}
        </div>
        <p className="login-footer">Your account is securely managed by Firebase Authentication.</p>
      </section>
    </main>
  );
}
