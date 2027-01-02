import React, { useState } from "react";
import "./Avatar.css";

export default function Avatar({ user, size = "medium", className = "", label = "Profile" }) {
  const [broken, setBroken] = useState(false);
  const name = user?.username || user?.name || "User";
  return <span className={`sarathi-avatar sarathi-avatar-${size} ${className}`} aria-label={label}>
    {user?.picture && !broken ? <img src={user.picture} alt="" onError={() => setBroken(true)} /> : name.charAt(0).toUpperCase()}
  </span>;
}
