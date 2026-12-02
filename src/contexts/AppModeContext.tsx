import { createContext, useContext, useMemo, useState, type ReactNode } from "react";

export type AppMode = "public" | "ministry";
export type MinistryProfile = "membro" | "lider";

interface AppModeValue {
  mode: AppMode;
  profile: MinistryProfile;
  canManage: boolean;
  setMode: (mode: AppMode) => void;
  setProfile: (profile: MinistryProfile) => void;
}

const AppModeContext = createContext<AppModeValue | null>(null);

function storedValue<T extends string>(key: string, choices: readonly T[], fallback: T): T {
  try {
    const stored = localStorage.getItem(key) as T | null;
    if (stored && choices.includes(stored)) return stored;
    if (stored) console.warn(`Valor salvo não reconhecido para ${key}; usando o padrão.`);
  } catch (error) {
    console.error(`Não foi possível ler ${key} do armazenamento local.`, error);
  }
  return fallback;
}

export function AppModeProvider({ children }: { children: ReactNode }) {
  const [mode, setModeState] = useState<AppMode>(() =>
    storedValue("cantus_app_mode", ["public", "ministry"], "public")
  );
  const [profile, setProfileState] = useState<MinistryProfile>(() =>
    storedValue("cantus_ministry_profile", ["membro", "lider"], "lider")
  );

  const value = useMemo<AppModeValue>(() => ({
    mode,
    profile,
    canManage: profile === "lider",
    setMode(nextMode) {
      try {
        localStorage.setItem("cantus_app_mode", nextMode);
      } catch (error) {
        console.error("Não foi possível salvar o modo do CANTUS.", error);
      }
      setModeState(nextMode);
    },
    setProfile(nextProfile) {
      try {
        localStorage.setItem("cantus_ministry_profile", nextProfile);
      } catch (error) {
        console.error("Não foi possível salvar o perfil do ministério.", error);
      }
      setProfileState(nextProfile);
    },
  }), [mode, profile]);

  return <AppModeContext.Provider value={value}>{children}</AppModeContext.Provider>;
}

export function useAppMode(): AppModeValue {
  const context = useContext(AppModeContext);
  if (!context) throw new Error("useAppMode deve ser usado dentro de AppModeProvider.");
  return context;
}
