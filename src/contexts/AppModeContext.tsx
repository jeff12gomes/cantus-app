import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { scheduleRepository } from "../services/scheduleService";
import type { MinistryMember } from "../types/cantus";
import { useAuth } from "./AuthContext";

export type AppMode = "public" | "ministry";
export type MinistryProfile = "membro" | "lider";

interface AppModeValue {
  mode: AppMode;
  profile: MinistryProfile;
  canManage: boolean;
  members: MinistryMember[];
  activeMember: MinistryMember | undefined;
  setMode: (mode: AppMode) => void;
  setProfile: (profile: MinistryProfile) => void;
  setActiveMemberId: (id: string) => void;
  refreshMembers: () => Promise<void>;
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
  const { user } = useAuth();
  const [mode, setModeState] = useState<AppMode>(() =>
    storedValue("cantus_app_mode", ["public", "ministry"], "public")
  );
  const [profile, setProfileState] = useState<MinistryProfile>(() =>
    storedValue("cantus_ministry_profile", ["membro", "lider"], "lider")
  );
  const [members, setMembers] = useState<MinistryMember[]>([]);
  const [activeMemberId, setActiveMemberIdState] = useState(() => {
    try {
      return localStorage.getItem("cantus_active_member_v2") ?? "";
    } catch (error) {
      console.error("Não foi possível ler o integrante simulado.", error);
      return "";
    }
  });

  async function refreshMembers(): Promise<void> {
    const updatedMembers = await scheduleRepository.getMembers();
    setMembers(updatedMembers);
    if (!updatedMembers.some((member) => member.id === activeMemberId)) {
      const preferred = updatedMembers.find((member) => member.perfil === profile) ?? updatedMembers[0];
      if (preferred) {
        setActiveMemberIdState(preferred.id);
        try {
          localStorage.setItem("cantus_active_member_v2", preferred.id);
          localStorage.setItem("cantus_ministry_profile", preferred.perfil);
        } catch (error) {
          console.error("Não foi possível salvar a identidade simulada.", error);
        }
      }
    }
  }

  useEffect(() => {
    refreshMembers().catch((error: unknown) => {
      console.error("Não foi possível carregar os integrantes do ministério.", error);
    });
  }, [user?.uid]);

  const activeMember = members.find((member) => member.id === activeMemberId);

  const value = useMemo<AppModeValue>(() => ({
    mode,
    profile,
    canManage: profile === "lider",
    members,
    activeMember,
    refreshMembers,
    setActiveMemberId(id) {
      setActiveMemberIdState(id);
      const selected = members.find((member) => member.id === id);
      if (selected) {
        setProfileState(selected.perfil);
        try {
          localStorage.setItem("cantus_ministry_profile", selected.perfil);
        } catch (error) {
          console.error("Não foi possível salvar o perfil do integrante simulado.", error);
        }
      }
      try {
        localStorage.setItem("cantus_active_member_v2", id);
      } catch (error) {
        console.error("Não foi possível salvar o integrante simulado.", error);
      }
    },
    setMode(nextMode) {
      try {
        localStorage.setItem("cantus_app_mode", nextMode);
      } catch (error) {
        console.error("Não foi possível salvar o modo do SelahSet.", error);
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
  }), [mode, profile, members, activeMember, activeMemberId]);

  return <AppModeContext.Provider value={value}>{children}</AppModeContext.Provider>;
}

export function useAppMode(): AppModeValue {
  const context = useContext(AppModeContext);
  if (!context) throw new Error("useAppMode deve ser usado dentro de AppModeProvider.");
  return context;
}
