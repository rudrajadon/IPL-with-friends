import React, { useState, useEffect } from "react";
import { API_BASE_URL } from "../config";
import { CloseIcon, TeamPicker, initialsOf } from "../ui";

const JoinRoomModal = ({ joinRoom, closeModal, account }) => {
  const [roomId, setRoomId] = useState("");
  const [teamId, setTeamId] = useState("");
  const [availableTeams, setAvailableTeams] = useState([]);
  // idle | loading | ready | not-found | error
  const [lookup, setLookup] = useState("idle");
  const normalizedRoomId = roomId.trim().toLowerCase();
  const canJoin = Boolean(
    account?.playerId && normalizedRoomId.length === 6 && teamId,
  );

  useEffect(() => {
    setTeamId("");

    if (normalizedRoomId.length === 6) {
      let cancelled = false;
      setLookup("loading");
      fetch(`${API_BASE_URL}/rooms/${normalizedRoomId}/teams`)
        .then((res) => {
          if (res.status === 404) return { notFound: true };
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          return res.json();
        })
        .then((data) => {
          if (cancelled) return;
          if (data?.notFound) {
            setAvailableTeams([]);
            setLookup("not-found");
            return;
          }
          setAvailableTeams(Array.isArray(data) ? data : []);
          setLookup("ready");
        })
        .catch((error) => {
          if (cancelled) return;
          console.error("Failed to fetch teams:", error);
          setAvailableTeams([]);
          setLookup("error");
        });
      return () => {
        cancelled = true;
      };
    }
    setAvailableTeams([]);
    setLookup("idle");
    return undefined;
  }, [normalizedRoomId]);

  const handleJoinRoom = () => {
    if (account?.playerId && normalizedRoomId && teamId) {
      joinRoom({
        playerId: account.playerId,
        roomId: normalizedRoomId,
        teamId,
      });
    }
  };

  const name = account?.username || "Not logged in";

  return (
    <div
      className="overlay as-sheet"
      onClick={closeModal}
      role="presentation"
    >
      <div
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="join-room-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sheet-handle" aria-hidden="true" />
        <div className="sheet-head">
          <div>
            <p className="eyebrow">Got a code from a friend?</p>
            <h2 id="join-room-title" className="sheet-title">
              Join a room
            </h2>
            <p className="sheet-sub">
              Enter the six-character room code, then pick an open franchise.
            </p>
          </div>
          <button
            className="icon-btn"
            onClick={closeModal}
            aria-label="Close"
          >
            <CloseIcon />
          </button>
        </div>

        <div className="sheet-body">
          <div className="signed-as">
            <span className="signed-as-avatar">{initialsOf(name)}</span>
            <div>
              <div className="signed-as-name">{name}</div>
              <div className="signed-as-meta">Signed in</div>
            </div>
          </div>

          <div>
            <label className="field-label" htmlFor="join-room-code">
              Room code
            </label>
            <input
              id="join-room-code"
              type="text"
              inputMode="text"
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck="false"
              placeholder="ABC123"
              value={roomId}
              onChange={(e) =>
                setRoomId(
                  e.target.value
                    .replace(/\s+/g, "")
                    .replace(/[^a-zA-Z0-9]/g, ""),
                )
              }
              maxLength="6"
              className="code-input"
            />
          </div>

          <div>
            <span className="field-label">Open franchises</span>
            <TeamPicker
              teams={availableTeams}
              value={teamId}
              onChange={setTeamId}
              emptyText={
                lookup === "loading"
                  ? "Looking up the room..."
                  : lookup === "not-found"
                    ? "We couldn't find that room. Check the code, or ask the host to create a new room."
                    : lookup === "error"
                      ? "Couldn't reach the game server. Try again in a moment."
                      : lookup === "ready"
                        ? "Every franchise in this room is already taken."
                        : "Enter the room code to see open franchises."
              }
            />
          </div>
        </div>

        <div className="sheet-foot">
          <button className="btn btn-ghost" onClick={closeModal}>
            Cancel
          </button>
          <button
            className="btn btn-primary"
            onClick={handleJoinRoom}
            disabled={!canJoin}
          >
            Join Room
          </button>
        </div>
      </div>
    </div>
  );
};

export default JoinRoomModal;
