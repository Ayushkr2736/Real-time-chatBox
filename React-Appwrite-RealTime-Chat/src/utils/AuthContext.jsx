// src/utils/AuthContext.jsx
import React, { createContext, useContext, useEffect, useState } from "react";
import client from "../appwriteConfig";
import { Account, ID } from "appwrite";

const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  const account = new Account(client);

  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  // Load the current session
  useEffect(() => {
    const loadUser = async () => {
      try {
        const res = await account.get(); // <- loads logged-in user
        setUser(res);
      } catch {
        setUser(null);
      } finally {
        setLoading(false);
      }
    };

    loadUser();
  }, []);

  // LOGIN
  const handleUserLogin = async (e, credentials) => {
    e.preventDefault();

    try {
      await account.createEmailPasswordSession(
        credentials.email,
        credentials.password
      );

      const loggedUser = await account.get();
      setUser(loggedUser);
    } catch (err) {
      alert("Invalid email or password");
      console.error("Login error:", err);
    }
  };

  // REGISTER
              const handleUserRegister = async (e, credentials) => {
  e.preventDefault();

  if (credentials.password1 !== credentials.password2) {
    alert("Passwords do not match");
    return;
  }

  if (credentials.password1.length < 8) {
    alert("Password must be at least 8 characters");
    return;
  }

  try {
    await account.create(
      ID.unique(),
      credentials.email,
      credentials.password1,
      credentials.name
    );

    // Auto login
    await account.createEmailPasswordSession(
      credentials.email,
      credentials.password1
    );

    const loggedUser = await account.get();
    setUser(loggedUser);
  } catch (err) {
    alert("Error creating account");
    console.error("Register error:", err);
  }
};

  // LOGOUT
  const handleLogout = async () => {
    await account.deleteSession("current");
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        handleUserLogin,
        handleUserRegister,
        handleLogout,
      }}
    >
      {loading ? <p>Loading...</p> : children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
