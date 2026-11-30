import React from "react";
import { fileUrl } from "./config";

// Franchise colours, tuned to read well on the dark navy background.
export const TEAM_COLORS = {
  CSK: "#f9cd05",
  MI: "#3b82f6",
  RCB: "#ef3340",
  KKR: "#8b5cf6",
  SRH: "#f97316",
  RR: "#ec4899",
  KXIP: "#e11d48",
  DD: "#2563eb",
};

export const TEAM_FULL_NAMES = {
  CSK: "Chennai Super Kings",
  MI: "Mumbai Indians",
  RCB: "Royal Challengers",
  KKR: "Kolkata Knight Riders",
  SRH: "Sunrisers Hyderabad",
  RR: "Rajasthan Royals",
  KXIP: "Kings XI Punjab",
  DD: "Delhi Daredevils",
};

const teamKey = (team) =>
  String(team?.name || team?.teamName || "")
    .trim()
    .toUpperCase();

export const teamColor = (team) => TEAM_COLORS[teamKey(team)] || "#6ea0ff";
export const teamFullName = (team) =>
  TEAM_FULL_NAMES[teamKey(team)] || team?.name || "";

// CSS custom property used by team-tinted components.
export const teamStyle = (team) => ({ "--team": teamColor(team) });

export const formatCr = (amount = 0) =>
  `₹${(Number(amount || 0) / 10000000).toFixed(2)} Cr`;

export const initialsOf = (name = "") =>
  String(name || "?")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || "")
    .join("") || "?";

export const TeamLogo = ({ team, logo, size = 40, className = "" }) => {
  const src = logo || team?.logo;
  if (!src) {
    return (
      <span
        className={`team-logo team-logo-fallback ${className}`}
        style={{ width: size, height: size, ...teamStyle(team) }}
      >
        {(team?.name || "?").slice(0, 3)}
      </span>
    );
  }

  return (
    <img
      src={fileUrl(src)}
      alt={team?.name ? `${team.name} logo` : "Team logo"}
      className={`team-logo ${className}`}
      style={{ width: size, height: size }}
      onError={(e) => {
        if (!e.currentTarget.dataset.fallbackTried) {
          e.currentTarget.dataset.fallbackTried = "true";
          e.currentTarget.src = `/logos/${src}`;
          return;
        }
        e.currentTarget.style.visibility = "hidden";
      }}
    />
  );
};

export const Brand = ({ label = "Auction" }) => (
  <div className="brand">
    <img src={fileUrl("ipl.png")} alt="IPL" className="brand-logo" />
    <span className="brand-divider" aria-hidden="true" />
    <span className="brand-label">{label}</span>
  </div>
);

// Generic placeholder avatars (ui-avatars) look out of place, so we draw a
// monogram instead and only use real photos when a player has one.
export const isPlaceholderImage = (src = "") =>
  /ui-avatars\.com/i.test(String(src || ""));

export const TeamPicker = ({ teams, value, onChange, emptyText }) => {
  if (!teams.length) {
    return <div className="picker-empty">{emptyText}</div>;
  }

  return (
    <div className="team-picker" role="radiogroup" aria-label="Franchise">
      {teams.map((team) => {
        const selected = String(value) === String(team.id);
        return (
          <button
            type="button"
            key={team.id}
            role="radio"
            aria-checked={selected}
            aria-label={team.name}
            className={`team-pick ${selected ? "is-selected" : ""}`}
            style={teamStyle(team)}
            onClick={() => onChange(String(team.id))}
          >
            <TeamLogo team={team} size={44} />
            <span className="team-pick-name">{team.name}</span>
          </button>
        );
      })}
    </div>
  );
};

export const CloseIcon = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
    <path
      d="M6 6l12 12M18 6L6 18"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
    />
  </svg>
);

export const CopyIcon = () => (
  <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
    <rect
      x="8"
      y="8"
      width="12"
      height="12"
      rx="3"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
    />
    <path
      d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
    />
  </svg>
);
