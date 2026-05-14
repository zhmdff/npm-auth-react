import React from "react";

export interface BaseSocialButtonProps {
  onLogin: () => void;
  text: string;
  icon: React.ReactNode;
  backgroundColor: string;
  hoverBackgroundColor: string;
  color?: string;
  className?: string;
  style?: React.CSSProperties;
  borderColor?: string;
  boxShadow?: string;
  hoverBoxShadow?: string;
}

export const BaseSocialButton = ({
  onLogin,
  text,
  icon,
  backgroundColor,
  hoverBackgroundColor,
  color = "#ffffff",
  className,
  style,
  borderColor = "none",
  boxShadow = "0 1px 2px 0 rgba(0,0,0,0.30)",
  hoverBoxShadow
}: BaseSocialButtonProps) => {
  const defaultButtonStyle: React.CSSProperties = {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor,
    color,
    border: borderColor === "none" ? "none" : `1px solid ${borderColor}`,
    borderRadius: "24px",
    padding: "0 16px",
    height: "40px",
    width: "100%",
    fontSize: "14px",
    fontWeight: 500,
    cursor: "pointer",
    transition: "background-color 0.2s, box-shadow 0.2s, border-color 0.2s",
    boxShadow,
    gap: "10px",
    outline: "none",
    ...style
  };

  return (
    <button 
      onClick={onLogin} 
      style={defaultButtonStyle} 
      className={className}
      onMouseOver={(e) => {
        e.currentTarget.style.backgroundColor = hoverBackgroundColor;
        if (hoverBoxShadow) {
          e.currentTarget.style.boxShadow = hoverBoxShadow;
        }
      }}
      onMouseOut={(e) => {
        e.currentTarget.style.backgroundColor = backgroundColor;
        e.currentTarget.style.boxShadow = boxShadow;
      }}
    >
      {icon}
      <span>{text}</span>
    </button>
  );
};
