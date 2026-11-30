import React, { useState, useEffect, useRef } from "react";
import { audioUrl } from "../config";
import {
  Brand,
  CopyIcon,
  TeamLogo,
  initialsOf,
  teamFullName,
  teamStyle,
} from "../ui";
import "./Lobby.css";

const installGlobalAudioUnlock = () => {
  if (typeof window === "undefined") return () => {};
  if (window.__auctionAudioUnlocked) return () => {};

  let removed = false;

  const cleanup = () => {
    if (removed) return;
    removed = true;
    window.removeEventListener("pointerdown", tryUnlock);
    window.removeEventListener("keydown", tryUnlock);
    window.removeEventListener("touchstart", tryUnlock);
  };

  const tryUnlock = () => {
    if (window.__auctionAudioUnlocked) {
      cleanup();
      return;
    }

    const probe = new Audio(audioUrl("ipl-start.mp3"));
    probe.muted = true;
    probe
      .play()
      .then(() => {
        probe.pause();
        try {
          probe.currentTime = 0;
        } catch {
          // no-op
        }
        window.__auctionAudioUnlocked = true;
        cleanup();
      })
      .catch(() => {
        // wait for next gesture
      });
  };

  window.addEventListener("pointerdown", tryUnlock);
  window.addEventListener("keydown", tryUnlock);
  window.addEventListener("touchstart", tryUnlock);

  return cleanup;
};

const Lobby = ({ socket, room, initialRoomState }) => {
  const [roomState, setRoomState] = useState(initialRoomState);
  const [copied, setCopied] = useState(false);
  const waitingAudioCtxRef = useRef(null);
  const waitingAudioBufferRef = useRef(null);
  const waitingAudioSourceRef = useRef(null);
  const waitingAudioGainRef = useRef(null);
  const waitingAudioLoadingPromiseRef = useRef(null);
  const waitingLoopBoundsRef = useRef({ start: 0, end: null });

  useEffect(() => {
    const cleanup = installGlobalAudioUnlock();
    return cleanup;
  }, []);

  const ensureWaitingAudioContext = () => {
    if (waitingAudioCtxRef.current) return waitingAudioCtxRef.current;

    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;

    const ctx = new Ctx();
    waitingAudioCtxRef.current = ctx;

    const gain = ctx.createGain();
    gain.gain.value = 0.45;
    gain.connect(ctx.destination);
    waitingAudioGainRef.current = gain;

    return ctx;
  };

  const stopWaitingMusic = () => {
    const source = waitingAudioSourceRef.current;
    if (source) {
      try {
        source.stop();
      } catch {
        // no-op
      }
      waitingAudioSourceRef.current = null;
    }
  };

  const ensureWaitingBuffer = async () => {
    if (waitingAudioBufferRef.current) return waitingAudioBufferRef.current;
    if (waitingAudioLoadingPromiseRef.current) {
      return waitingAudioLoadingPromiseRef.current;
    }

    const ctx = ensureWaitingAudioContext();
    if (!ctx) return null;

    waitingAudioLoadingPromiseRef.current = fetch(audioUrl("ipl-waiting.mp3"))
      .then((res) => res.arrayBuffer())
      .then((arr) => ctx.decodeAudioData(arr))
      .then((buffer) => {
        waitingAudioBufferRef.current = buffer;

        const detectLoopBounds = () => {
          const primary = buffer.getChannelData(0);
          if (!primary || primary.length === 0) {
            return { start: 0, end: buffer.duration };
          }

          const threshold = 0.002;
          let first = -1;
          let last = -1;

          for (let i = 0; i < primary.length; i += 1) {
            if (Math.abs(primary[i]) > threshold) {
              first = i;
              break;
            }
          }

          for (let i = primary.length - 1; i >= 0; i -= 1) {
            if (Math.abs(primary[i]) > threshold) {
              last = i;
              break;
            }
          }

          if (first < 0 || last < 0 || last <= first) {
            return { start: 0, end: buffer.duration };
          }

          const margin = 0.01;
          const start = Math.max(0, first / buffer.sampleRate - margin);
          const end = Math.min(
            buffer.duration,
            last / buffer.sampleRate + margin,
          );

          if (end - start < 1) {
            return { start: 0, end: buffer.duration };
          }

          return { start, end };
        };

        waitingLoopBoundsRef.current = detectLoopBounds();
        waitingAudioLoadingPromiseRef.current = null;
        return buffer;
      })
      .catch(() => {
        waitingAudioLoadingPromiseRef.current = null;
        return null;
      });

    return waitingAudioLoadingPromiseRef.current;
  };

  const resumeContextWithRetry = (ctx, onResumed) => {
    if (!ctx || ctx.state !== "suspended") {
      onResumed();
      return;
    }

    const retry = () => {
      window.removeEventListener("pointerdown", retry);
      window.removeEventListener("keydown", retry);
      window.removeEventListener("touchstart", retry);
      ctx
        .resume()
        .then(onResumed)
        .catch(() => {
          // no-op
        });
    };

    window.addEventListener("pointerdown", retry, { once: true });
    window.addEventListener("keydown", retry, { once: true });
    window.addEventListener("touchstart", retry, { once: true });

    ctx
      .resume()
      .then(onResumed)
      .catch(() => {
        // Wait for user gesture listeners above.
      });
  };

  const playWaitingMusicSynced = async (startAt) => {
    if (!Number.isFinite(startAt)) return;

    const ctx = ensureWaitingAudioContext();
    if (!ctx) return;

    const buffer = await ensureWaitingBuffer();
    if (!buffer) return;

    const startPlayback = () => {
      stopWaitingMusic();

      const bounds = waitingLoopBoundsRef.current || {
        start: 0,
        end: buffer.duration,
      };
      const loopStart = Math.max(
        0,
        Math.min(bounds.start || 0, buffer.duration - 0.1),
      );
      const loopEnd = Math.max(
        loopStart + 0.1,
        Math.min(
          Number.isFinite(bounds.end) ? bounds.end : buffer.duration,
          buffer.duration,
        ),
      );
      const loopLength = Math.max(0.1, loopEnd - loopStart);

      const elapsedSeconds = Math.max(0, (Date.now() - startAt) / 1000);
      const loopOffset = elapsedSeconds % loopLength;
      const sourceOffset = loopStart + loopOffset;

      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      source.loopStart = loopStart;
      source.loopEnd = loopEnd;
      source.connect(waitingAudioGainRef.current || ctx.destination);
      source.start(0, sourceOffset);
      waitingAudioSourceRef.current = source;
    };

    resumeContextWithRetry(ctx, startPlayback);
  };

  useEffect(() => {
    const handleRoomUpdate = (updatedRoom) => {
      setRoomState(updatedRoom);
    };

    socket.on("updateRoom", handleRoomUpdate);

    return () => {
      socket.off("updateRoom", handleRoomUpdate);
    };
  }, [socket]);

  useEffect(() => {
    setRoomState(initialRoomState);
  }, [initialRoomState]);

  useEffect(() => {
    const startedAt = Number(roomState?.waitingMusicStartedAt);
    const isInLobby = !roomState?.auctionStarted;

    if (isInLobby && Number.isFinite(startedAt)) {
      playWaitingMusicSynced(startedAt);
    } else {
      stopWaitingMusic();
    }

    return () => {
      stopWaitingMusic();
    };
  }, [roomState?.auctionStarted, roomState?.waitingMusicStartedAt]);

  useEffect(
    () => () => {
      stopWaitingMusic();
      const ctx = waitingAudioCtxRef.current;
      if (ctx && ctx.state !== "closed") {
        ctx.close().catch(() => {
          // no-op
        });
      }
    },
    [],
  );

  const selectTeam = (teamId) => {
    const team = roomState.teams.find((t) => t.id === teamId);
    const status = deriveTeamStatus(team);
    if (status !== "available") return;
    socket.emit("selectTeam", { roomId: room, teamId });
  };

  const startAuction = () => {
    socket.emit("startAuction", room);
  };

  const copyRoomCode = async () => {
    try {
      await navigator.clipboard.writeText(room);
      setCopied(true);
      setTimeout(() => setCopied(false), 1400);
    } catch (err) {
      console.error("Failed to copy room code", err);
    }
  };

  if (!roomState) {
    return (
      <div className="screen-loading">
        <span className="spinner" aria-hidden="true" />
        Joining room
      </div>
    );
  }

  const safeTeams = Array.isArray(roomState.teams) ? roomState.teams : [];
  const roomCode = typeof room === "string" ? room.toUpperCase() : "------";

  const participants = Object.entries(roomState.users || {});
  const allParticipantsPickedTeam =
    participants.length > 0 &&
    participants.every(([, user]) => Boolean(user.team));
  const canStartAuction =
    participants.length >= 2 &&
    allParticipantsPickedTeam &&
    !roomState.auctionStarted;
  const assignedTeams = safeTeams.filter((team) => Boolean(team.owner)).length;
  const totalSlots = safeTeams.length || 8;

  const deriveTeamStatus = (team) => {
    if (!team.owner) return "available";
    if (team.owner === socket.id) return "yours";
    return "taken";
  };

  const getOwnerName = (team) => {
    if (!team.owner) return "Unassigned";
    if (team.owner === socket.id) return "You";
    return roomState.users?.[team.owner]?.name || "Unknown";
  };

  const isHost = roomState.admin === socket.id;
  const statusText =
    participants.length < 2
      ? "Waiting for at least one more friend to join."
      : !allParticipantsPickedTeam
        ? "Everyone needs a franchise before the auction can start."
        : roomState.auctionStarted
          ? "The auction has already started."
          : isHost
            ? "Everyone is in. Start the auction when you're ready."
            : "Everyone is in. Waiting for the host to start.";

  const startLabel = isHost
    ? canStartAuction
      ? "Enter Auction Room"
      : "Waiting for players"
    : "Waiting for host";

  return (
    <div className="lobby">
      <header className="topbar">
        <Brand label="Lobby" />
        <div className="topbar-right">
          <button
            className="code-pill"
            onClick={copyRoomCode}
            title="Copy room code"
          >
            <span className="code-pill-label">Room</span>
            <span className="code-pill-value">
              {copied ? "COPIED" : roomCode}
            </span>
            <CopyIcon />
          </button>
        </div>
      </header>

      <main className="lobby-main">
        <section className="lobby-head">
          <div>
            <p className="eyebrow">Pre-auction</p>
            <h1 className="lobby-title">
              Auction room <span className="grad-text">lobby.</span>
            </h1>
            <p className="lobby-sub">
              Share the code <strong className="gold-text">{roomCode}</strong>{" "}
              with your friends. Each of you takes one franchise.
            </p>
          </div>
          <div className="lobby-count">
            <span className="lobby-count-value num">
              {assignedTeams}
              <span>/{totalSlots}</span>
            </span>
            <span className="eyebrow">Franchises taken</span>
          </div>
        </section>

        <div className="lobby-grid">
          <section className="lobby-teams" aria-label="Franchises">
            <div className="franchise-grid">
              {safeTeams.map((team) => {
                const status = deriveTeamStatus(team);
                const ownerName = getOwnerName(team);

                return (
                  <div
                    key={team.id}
                    className={`franchise is-${status}`}
                    style={teamStyle(team)}
                  >
                    <TeamLogo team={team} size={56} />
                    <div className="franchise-text">
                      <span className="franchise-name">{team.name}</span>
                      <span className="franchise-full">
                        {teamFullName(team)}
                      </span>
                    </div>
                    <span className="franchise-owner">
                      {status === "available" ? (
                        <span className="franchise-open">Open</span>
                      ) : status === "yours" ? (
                        <span className="franchise-you">You</span>
                      ) : (
                        <>
                          <span className="franchise-avatar">
                            {initialsOf(ownerName)}
                          </span>
                          <span className="franchise-owner-name">
                            {ownerName}
                          </span>
                        </>
                      )}
                    </span>
                  </div>
                );
              })}
            </div>
          </section>

          <aside className="lobby-side">
            <div className="host-card">
              <p className="eyebrow">{isHost ? "You're the host" : "Host"}</p>
              <p className="host-status">
                <span
                  className={`host-dot ${canStartAuction ? "is-ready" : ""}`}
                  aria-hidden="true"
                />
                {statusText}
              </p>
              <div className="lobby-dock">
                <button
                  className="btn btn-gold btn-block"
                  onClick={startAuction}
                  disabled={!canStartAuction || !isHost}
                >
                  {startLabel}
                </button>
              </div>
            </div>

            <div className="rules">
              <h2 className="rules-title">House rules</h2>
              <ol className="rules-list">
                <li>
                  <strong>₹100 Cr purse.</strong> Every franchise starts with
                  the same mega-auction budget. Spend it wisely.
                </li>
                <li>
                  <strong>Raise by 25L, 50L or 1 Cr</strong> at any point while
                  a player is under the hammer.
                </li>
                <li>
                  <strong>Exactly 15 players.</strong> At least 4 batters, 4
                  bowlers and 1 wicketkeeper, with no more than 6 overseas.
                </li>
                <li>
                  <strong>Points decide it.</strong> Each player carries a
                  value based on form and record. Highest total wins.
                </li>
              </ol>
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
};

export default Lobby;
