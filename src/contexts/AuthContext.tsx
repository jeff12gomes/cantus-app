import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  type User,
} from "firebase/auth";
import { auth, firebaseAvailable, firebaseConfigured } from "../lib/firebase";
import { migrateLegacyData } from "../services/firebaseMigration";

interface AuthContextValue {
  user: User | null;
  authReady: boolean;
  firebaseAvailable: boolean;
  firebaseConfigured: boolean;
  migrationError: string;
  signIn: (email: string, password: string) => Promise<void>;
  createAccount: (email: string, password: string) => Promise<void>;
  signOutUser: () => Promise<void>;
  retryMigration: () => Promise<void>;
  clearMigrationError: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(!auth);
  const [migrationError, setMigrationError] = useState("");

  useEffect(() => {
    if (!auth) return;
    return onAuthStateChanged(auth, async (nextUser) => {
      if (nextUser) {
        try {
          await migrateLegacyData(nextUser.uid);
          setMigrationError("");
        } catch (error) {
          console.error("Não foi possível importar os dados locais para o Firestore.", error);
          setMigrationError("Não foi possível concluir a importação dos dados locais. Seus dados neste dispositivo foram preservados; tente novamente quando estiver online.");
        }
      }
      setUser(nextUser);
      setAuthReady(true);
    }, (error) => {
      console.error("Não foi possível verificar a sessão do Firebase Auth.", error);
      setMigrationError("Não foi possível verificar sua sessão. Recarregue o aplicativo e tente novamente.");
      setAuthReady(true);
    });
  }, []);

  const value = useMemo<AuthContextValue>(() => ({
    user,
    authReady,
    firebaseAvailable,
    firebaseConfigured,
    migrationError,
    async signIn(email, password) {
      if (!auth || !firebaseAvailable) throw new Error("O Firebase ainda não está configurado neste aplicativo.");
      await signInWithEmailAndPassword(auth, email.trim(), password);
    },
    async createAccount(email, password) {
      if (!auth || !firebaseAvailable) throw new Error("O Firebase ainda não está configurado neste aplicativo.");
      await createUserWithEmailAndPassword(auth, email.trim(), password);
    },
    async signOutUser() {
      if (auth) await signOut(auth);
    },
    async retryMigration() {
      if (!user) throw new Error("Entre na sua conta antes de repetir a importação.");
      try {
        await migrateLegacyData(user.uid);
        setMigrationError("");
      } catch (error) {
        console.error("Não foi possível repetir a importação dos dados locais.", error);
        setMigrationError("A importação ainda não foi concluída. Verifique a conexão e as regras do Firestore.");
        throw error;
      }
    },
    clearMigrationError() {
      setMigrationError("");
    },
  }), [user, authReady, migrationError]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth deve ser usado dentro de AuthProvider.");
  return context;
}
