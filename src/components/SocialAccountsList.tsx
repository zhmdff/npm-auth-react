"use client";

import React from "react";
import { useAuth } from "../context/AuthContext";

export interface SocialAccountsListProps {
  className?: string;
  onUnlink?: (provider: string) => void;
  showUnlink?: boolean;
}

export const SocialAccountsList: React.FC<SocialAccountsListProps> = ({
  className = "",
  onUnlink,
  showUnlink = true,
}) => {
  const { User, unlinkAccount } = useAuth();
  const [isUnlinking, setIsUnlinking] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  if (!User) return null;

  const handleUnlink = async (provider: string) => {
    if (!window.confirm(`Are you sure you want to unlink your ${provider} account?`)) return;
    
    setIsUnlinking(provider);
    setError(null);
    try {
      const result = await unlinkAccount(provider);
      if (result.Success) {
        if (onUnlink) onUnlink(provider);
      } else {
        setError(result.ErrorMessage || `Failed to unlink ${provider}.`);
      }
    } catch (err) {
      setError("An unexpected error occurred.");
    } finally {
      setIsUnlinking(null);
    }
  };

  const linkedProviders = User.SocialAccounts || [];

  return (
    <div className={`zhmdff-auth-social-list ${className}`}>
      {error && <div style={{ color: "#d93025", marginBottom: "10px", fontSize: "14px" }}>{error}</div>}
      
      {linkedProviders.length === 0 ? (
        <p style={{ color: "#666", fontSize: "14px", fontStyle: "italic" }}>No social accounts linked.</p>
      ) : (
        <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
          {linkedProviders.map((acc) => (
            <li 
              key={acc.Provider} 
              style={{ 
                display: "flex", 
                justifyContent: "space-between", 
                alignItems: "center", 
                padding: "10px", 
                borderBottom: "1px solid #eee" 
              }}
            >
              <div>
                <span style={{ fontWeight: "bold" }}>{acc.Provider}</span>
                {acc.Email && <span style={{ marginLeft: "10px", color: "#666", fontSize: "13px" }}>({acc.Email})</span>}
              </div>
              
              {showUnlink && (
                <button
                  onClick={() => handleUnlink(acc.Provider)}
                  disabled={isUnlinking === acc.Provider}
                  style={{
                    backgroundColor: "transparent",
                    color: "#d93025",
                    border: "1px solid #d93025",
                    borderRadius: "4px",
                    padding: "4px 8px",
                    fontSize: "12px",
                    cursor: isUnlinking === acc.Provider ? "not-allowed" : "pointer"
                  }}
                >
                  {isUnlinking === acc.Provider ? "Unlinking..." : "Unlink"}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};
