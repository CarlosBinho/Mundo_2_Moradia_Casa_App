import React, { createContext, ReactNode, useState, useEffect, useContext } from 'react';
import { User, UserProfile } from '@/types/user';
import { authService } from '@/services';

interface AuthContextData {
  user: User | null;
  loading: boolean;
  error: string | null;
  signUp: (email: string, password: string, displayName: string) => Promise<void>;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  updateProfile: (data: Partial<UserProfile>) => Promise<void>;
  deleteAccount: (password?: string) => Promise<void>;
}

export const AuthContext = createContext<AuthContextData>({} as AuthContextData);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = authService.onAuthStateChanged(
      (currentUser) => {
        setUser(currentUser);
        setLoading(false);
      },
      (err) => {
        setError(err instanceof Error ? err.message : 'Erro inesperado');
        setLoading(false);
      },
    );

    return () => unsubscribe();
  }, []);

  const signUp = async (email: string, password: string, displayName: string) => {
    try {
      setError(null);
      setUser(await authService.signUp(email, password, displayName));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro inesperado');
      throw err;
    }
  };

  const signIn = async (email: string, password: string) => {
    try {
      setError(null);
      setUser(await authService.signIn(email, password));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro inesperado');
      throw err;
    }
  };

  const signOut = async () => {
    try {
      setError(null);
      await authService.signOut();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro inesperado');
      throw err;
    }
  };

  const resetPassword = async (email: string) => {
    try {
      setError(null);
      await authService.resetPassword(email);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro inesperado');
      throw err;
    }
  };

  const updateProfile = async (data: Partial<UserProfile>) => {
    try {
      setError(null);
      if (user) {
        await authService.updateProfile(user.uid, data);
        setUser({ ...user, ...data } as User);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro inesperado');
      throw err;
    }
  };

  const deleteAccount = async (password?: string) => {
    try {
      setError(null);
      if (user) {
        await authService.deleteAccount(user.uid, password);
        setUser(null);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro inesperado');
      throw err;
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        error,
        signUp,
        signIn,
        signOut,
        resetPassword,
        updateProfile,
        deleteAccount,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined || Object.keys(context).length === 0) {
    throw new Error('useAuth deve ser usado dentro de um AuthProvider');
  }
  return context;
};
