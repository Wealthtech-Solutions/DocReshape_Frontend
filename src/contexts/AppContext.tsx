import React, { createContext, useContext, useState, useEffect } from 'react';
import authAPI from '@/services/authService';
import { toast } from '@/components/ui/use-toast';

interface User {
  _id?: string;
  id?: string;
  name: string;
  email: string;
  avatar?: string;
  country?: string;
  plan?: string;
  createdAt: Date;
  conversionsThisMonth?: number;
  totalConversions?: number;
  adminAccess?: "admin" | "super_admin" | null;
  [key: string]: any;
}

interface AppContextType {
  sidebarOpen: boolean;
  toggleSidebar: () => void;
  user: User | null;
  loadingUser: boolean;
  isAuthenticated: boolean;
  fetchUser: () => Promise<void>;
  setUser: React.Dispatch<React.SetStateAction<User | null>>;
  setIsAuthenticated: React.Dispatch<React.SetStateAction<boolean>>;
  reloading: boolean;
  setReloading: React.Dispatch<React.SetStateAction<boolean>>

}

const defaultAppContext: AppContextType = {
  sidebarOpen: false,
  toggleSidebar: () => {},
  user: null,
  isAuthenticated: false,
  loadingUser: false,
  fetchUser: async () => {},
  setUser: () => {},
  setIsAuthenticated: () => {},
  reloading: false,
  setReloading: () => {}
};

const AppContext = createContext<AppContextType>(defaultAppContext);

export const useAppContext = () => useContext(AppContext);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [loadingUser, setLoadingUser] = useState(true);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [reloading, setReloading] = useState(true); // start as true until we check token

  const toggleSidebar = () => setSidebarOpen((prev) => !prev);

  const fetchUser = async () => {
    if (!localStorage.getItem("token")) {
      setLoadingUser(false);
      return;
    }

    try {
      setLoadingUser(true);
      setUser(await authAPI.getUser());
      setIsAuthenticated(true);
    } catch (error) {
      setUser(null);
      setIsAuthenticated(false);
      const status = error?.response?.status;
      if (status === 401 || status === 404) localStorage.removeItem("token");
      toast({
        title: status === 401 ? "Session expired" : "Could not restore your session",
        description: status === 401 ? "Please sign in again." : undefined,
        variant: "destructive",
      });
    } finally {
      setLoadingUser(false);
    }
  };

  useEffect(() => {
    void fetchUser().finally(() => setReloading(false));
  }, []);

  return (
    <AppContext.Provider
      value={{
        sidebarOpen,
        toggleSidebar,
        user,
        loadingUser,
        fetchUser,
        setUser,
        isAuthenticated,
        setIsAuthenticated,
        reloading, 
        setReloading
      }}
    >
      {children}
    </AppContext.Provider>
  );
};
