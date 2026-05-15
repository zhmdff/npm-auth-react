import React from "react";
import { useAuth } from "../context/AuthContext";
import { BaseSocialButton } from "./BaseSocialButton";

export interface AppleLoginButtonProps {
  returnUrl?: string;
  text?: string;
  className?: string;
  style?: React.CSSProperties;
  onClick?: () => void;
}

export const AppleLoginButton = ({ 
  returnUrl, 
  text = "Sign in with Apple", 
  className, 
  style,
  onClick
}: AppleLoginButtonProps) => {
  const { loginWithApple } = useAuth();

  return (
    <BaseSocialButton
      onLogin={onClick || (() => loginWithApple(returnUrl))}
      text={text}
      className={className}
      style={style}
      backgroundColor="#000000"
      hoverBackgroundColor="#333333"
      icon={
        <svg width="16" height="16" viewBox="0 0 170 170" xmlns="http://www.w3.org/2000/svg" fill="currentColor">
          <path d="M150.37 130.25c-2.45 5.66-5.35 10.87-8.71 15.66-4.58 6.53-8.33 11.05-11.22 13.56-4.48 4.12-9.28 6.23-14.42 6.35-3.69 0-8.14-1.05-13.32-3.18-5.197-2.12-9.973-3.17-14.34-3.17-4.58 0-9.492 1.05-14.746 3.17-5.262 2.13-9.501 3.24-12.742 3.35-5.202.12-9.892-1.99-14.065-6.35-2.887-2.51-6.66-7.03-11.336-13.56-3.364-4.79-6.232-10-8.604-15.66-2.454-5.79-4.303-12.35-5.542-19.66-1.242-7.31-1.859-14.47-1.859-21.48 0-12.68 2.636-23.51 7.904-32.48 5.271-8.97 12.433-14.35 21.493-16.14 4.004-.56 8.752.43 14.246 2.96 5.484 2.53 9.55 3.8 12.182 3.8 2.12 0 6.438-1.39 12.956-4.17 6.518-2.77 12.004-3.89 16.46-3.35 10.942 1.05 19.082 5.24 24.413 12.56-10.33 6.37-15.49 15.39-15.49 27.05 0 9.1 3.14 16.81 9.42 23.11 3.2 3.2 6.78 5.56 10.74 7.1zM114.28 15.61c0 8.08-3 15.71-9.01 22.88-7.35 8.7-16.24 13.89-26.68 15.58-.22-1.16-.34-2.33-.34-3.5 0-7.7 2.87-15.18 8.61-22.42 4.41-5.54 9.87-10.03 16.38-13.48 4.67-2.48 9.06-3.9 13.16-4.27 1.25 10.42-2.12 25.21-2.12 25.21z"/>
        </svg>
      }
    />
  );
};
