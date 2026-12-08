import React, { createContext, useContext } from "react";

const UserContext = createContext(null);

export function UserProvider({ username, children }) {
  return (
    <UserContext.Provider value={{ username }}>
      {children}
    </UserContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components -- o contexto e o hook ficam juntos de propósito
export function useUser() {
  const ctx = useContext(UserContext);
  return ctx;
}
