"use client";
import { useContext } from "react";
import { AuthContext } from "@/contexts/AuthContext";
import { isAdminRole } from "@/lib/roles";

export function useCan() {
  const user = useContext(AuthContext)?.user;
  return (permission: string) =>
    isAdminRole(user?.role) || Boolean(user?.permissions?.includes(permission));
}
