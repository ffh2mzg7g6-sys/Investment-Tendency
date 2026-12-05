/**
 * 사용자 설정: 닉네임, 온보딩 완료 여부 (SPEC 14장). 저장 키: user
 */
import { create } from "zustand";
import { getStorage } from "@/services/storage";
import type { UserSettings } from "@/types/session";

interface UserStore extends UserSettings {
  hydrated: boolean;
  hydrate(): void;
  completeOnboarding(): void;
  setNickname(nickname: string | null): void;
}

export const useUserStore = create<UserStore>()((set, get) => {
  const persist = () => {
    const { nickname, onboardingCompleted } = get();
    getStorage().set("user", { nickname, onboardingCompleted });
  };

  return {
    hydrated: false,
    nickname: null,
    onboardingCompleted: false,

    hydrate() {
      if (get().hydrated) return;
      set({ ...getStorage().get("user"), hydrated: true });
    },

    completeOnboarding() {
      if (get().onboardingCompleted) return;
      set({ onboardingCompleted: true });
      persist();
    },

    setNickname(nickname) {
      const trimmed = nickname?.trim().slice(0, 20) || null;
      set({ nickname: trimmed });
      persist();
    },
  };
});
