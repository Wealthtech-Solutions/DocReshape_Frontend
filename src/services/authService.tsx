import axios from "axios";
import { apiOrigin } from "./apiOrigin";

export const AuthService = axios.create({
  baseURL: apiOrigin + "/ducconverter/auth",
});

// ✅ Automatically attach token to every request
AuthService.interceptors.request.use((config) => {
  const token = localStorage.getItem("token"); // use SecureStore in React Native
  if (token && !config.headers.Authorization) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

interface SigninData {
  email: string;
  password: string;
}

interface SignupData {
  name: string;
  email: string;
  password: string;
  country?: string;
  avatar?: string;
}

export interface SignupVerification {
  challengeId: string;
  verification: "sent" | "unavailable" | "failed" | "cooldown" | "invalid";
  ownerSetup: boolean;
}

type PasswordResetProof = { challengeId: string; code: string } | { token: string };

interface UpdateUserData {
  name?: string;
  country?: string;
  avatar?: string;
  email?: string;
}

export const authAPI = {
  // 🟢 Signup
  signup: async (data: SignupData): Promise<SignupVerification> => {
    try {
      const res = await AuthService.post<SignupVerification>("/signup", data);
      return res.data;
    } catch (error: any) {
      console.error("Signup error:", error);
      throw new Error(error.response?.data?.message || "Signup failed");
    }
  },

  verifySignup: async (challengeId: string, code: string) => {
    try {
      const { data } = await AuthService.post("/signup/verify", { challengeId, code });
      localStorage.setItem("token", data.token);
      return data;
    } catch (error) {
      throw new Error(axios.isAxiosError(error) && error.response?.data?.message || "Could not verify your email.");
    }
  },

  resendSignupCode: async (challengeId: string) => {
    try {
      await AuthService.post("/signup/resend", { challengeId });
    } catch (error) {
      throw new Error(axios.isAxiosError(error) && error.response?.data?.message || "Could not send a new code.");
    }
  },

  stopSignupReminders: async (token: string) => {
    try {
      await AuthService.post("/signup/reminders/stop", { token });
    } catch (error) {
      throw new Error(axios.isAxiosError(error) && error.response?.data?.message || "Could not stop signup reminders.");
    }
  },

  // 🟢 Signin
  signin: async (data: SigninData) => {
    try {
      const res = await AuthService.post("/login", data);
      const { token } = res.data;
      if (token) localStorage.setItem("token", token);
      return res.data;
    } catch (error: any) {
      console.error("Signin error:", error);
      throw new Error(error.response?.data?.message || "Signin failed");
    }
  },

  // 🟢 Get current user
  getUser: async () => {
    try {
      const res = await AuthService.get("/user");
      return res.data;
    } catch (error: any) {
      console.error("Get user error:", error);
      throw error;
    }
  },

  updateUser: async (data: UpdateUserData) => {
    try {
      const res = await AuthService.put("/update", data);
      return res.data;
    } catch (error: any) {
      console.error("Update user error:", error);
      throw new Error(error.response?.data?.message || "Failed to update user");
    }
  },

  // 🟢 Forgot password
  forgotPassword: async (email: string) => {
    try {
      const res = await AuthService.post("/forgot-password", { email });
      return res.data;
    } catch (error: any) {
      console.error("Forgot password error:", error);
      throw new Error(error.response?.data?.message || "Could not send the reset code.");
    }
  },

  // 🟢 Reset password
  resetPassword: async (proof: PasswordResetProof, newPassword: string) => {
    try {
      const res = await AuthService.post("/reset-password", { ...proof, newPassword });
      return res.data;
    } catch (error: any) {
      console.error("Reset password error:", error);
      throw new Error(error.response?.data?.message || "Failed to reset password");
    }
  },

  // 🟢 Change password (authenticated)
  changePassword: async (currentPassword: string, newPassword: string) => {
    try {
      const res = await AuthService.post("/change-password", {
        currentPassword,
        newPassword,
      });
      return res.data;
    } catch (error: any) {
      console.error("Change password error:", error);
      throw new Error(error.response?.data?.message || "Failed to change password");
    }
  },

  // 🟢 Logout
  logout: async (token: string) => {
    try {
      await AuthService.post("/logout", undefined, { headers: { Authorization: `Bearer ${token}` } });
    } catch (error: any) {
      if (error.response?.status !== 401) throw new Error(error.response?.data?.message || "Logout failed");
    }
    if (localStorage.getItem("token") === token) localStorage.removeItem("token");
    return { message: "Logout successful" };
  },
};

export default authAPI;
