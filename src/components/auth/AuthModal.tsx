import { useState, type FormEvent } from "react";
import { useAuth } from "../../contexts/AuthContext";

interface AuthModalProps {
  onClose: () => void;
}

export function AuthModal({ onClose }: AuthModalProps) {
  const { signIn, createAccount } = useAuth();
  const [creatingAccount, setCreatingAccount] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");
    setBusy(true);
    try {
      if (creatingAccount) await createAccount(email, password);
      else await signIn(email, password);
      onClose();
    } catch (error) {
      console.error("Não foi possível autenticar no Firebase.", error);
      const code = error && typeof error === "object" && "code" in error
        ? String(error.code)
        : "";
      const messages: Record<string, string> = {
        "auth/email-already-in-use": "Este e-mail já possui uma conta. Entre com sua senha.",
        "auth/invalid-email": "Informe um e-mail válido.",
        "auth/invalid-credential": "E-mail ou senha incorretos.",
        "auth/weak-password": "A senha deve ter pelo menos 6 caracteres.",
        "auth/too-many-requests": "Muitas tentativas. Aguarde e tente novamente.",
        "auth/network-request-failed": "Sem conexão. Verifique sua internet e tente novamente.",
        "auth/operation-not-allowed": "Ative o provedor E-mail/Senha no Firebase Authentication.",
      };
      setErrorMessage(messages[code] ?? "Não foi possível autenticar. Verifique os dados e tente novamente.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <section className="install-help auth-modal" role="dialog" aria-modal="true" aria-labelledby="auth-title">
        <button type="button" className="icon-button" onClick={onClose} aria-label="Fechar">×</button>
        <p className="eyebrow">SELAHSET NA NUVEM</p>
        <h2 id="auth-title">{creatingAccount ? "Criar conta" : "Entrar"}</h2>
        <p>Sincronize suas músicas e dados do ministério neste dispositivo.</p>
        <form className="auth-form" onSubmit={(event) => void submit(event)}>
          <label>
            E-mail
            <input
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </label>
          <label>
            Senha
            <input
              type="password"
              autoComplete={creatingAccount ? "new-password" : "current-password"}
              minLength={6}
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </label>
          {errorMessage && <p className="auth-error" role="alert">{errorMessage}</p>}
          <button type="submit" className="primary-button" disabled={busy}>
            {busy ? "Aguarde…" : creatingAccount ? "Criar conta" : "Entrar"}
          </button>
        </form>
        <button
          type="button"
          className="text-button auth-mode-toggle"
          onClick={() => {
            setCreatingAccount((current) => !current);
            setErrorMessage("");
          }}
        >
          {creatingAccount ? "Já tenho uma conta" : "Criar uma nova conta"}
        </button>
      </section>
    </div>
  );
}
