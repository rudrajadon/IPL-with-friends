import React, { useEffect, useMemo, useRef, useState } from "react";
import { audioUrl, fileUrl } from "../config";
import "./Results.css";
import { Brand, CloseIcon, TeamLogo, teamFullName, teamStyle } from "../ui";

const WINNER_POPUP_DELAY_MS = 0;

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

const formatCr = (amount = 0) =>
  `₹${(Number(amount || 0) / 10000000).toFixed(2)} Cr`;

const getNormalizedRole = (role = "") => String(role || "").toLowerCase();

const getRoleCounts = (players = []) => {
  return players.reduce(
    (acc, player) => {
      const role = getNormalizedRole(player?.role);
      if (role.includes("wicket") || role.includes("wk")) acc.wk += 1;
      if (role.includes("bowl")) acc.bowler += 1;
      if (role.includes("bat")) acc.batsman += 1;
      return acc;
    },
    { batsman: 0, bowler: 0, wk: 0 },
  );
};

const evaluateTeamRules = (team) => {
  const players = team?.players || [];
  const counts = getRoleCounts(players);
  const failures = [];

  if (players.length !== 15) failures.push("15 member squad completed");
  if (counts.batsman < 4) failures.push("4 batsman minimum");
  if (counts.bowler < 4) failures.push("4 bowler minimum");
  if (counts.wk < 1) failures.push("1 wk minimum");

  return {
    isQualified: failures.length === 0,
    failures,
    counts,
    squadSize: players.length,
  };
};

const Results = ({ room, initialRoomState }) => {
  const [showWinnerPopup, setShowWinnerPopup] = useState(false);
  const [winnerPopupClosed, setWinnerPopupClosed] = useState(false);
  const [winnerRevealed, setWinnerRevealed] = useState(false);
  const [selectedTeam, setSelectedTeam] = useState(null);
  const winnerThemeAudioRef = useRef(null);
  const lastWinnerThemePlayedForRef = useRef(null);
  const winnerRetryCleanupRef = useRef(null);
  const teams = initialRoomState?.teams || [];
  const winnerPopupAt = Number(initialRoomState?.winnerPopupAt);

  const processed = useMemo(() => {
    const active = [...teams]
      .filter((team) => Boolean(team.owner))
      .map((team) => ({
        ...team,
        _evaluation: evaluateTeamRules(team),
      }));

    const qualified = active
      .filter((team) => team._evaluation.isQualified)
      .sort((a, b) => {
        const pointDiff = (b.points || 0) - (a.points || 0);
        if (pointDiff !== 0) return pointDiff;
        return (b.purse || 0) - (a.purse || 0);
      });

    const disqualified = active
      .filter((team) => !team._evaluation.isQualified)
      .sort((a, b) => {
        const pointDiff = (b.points || 0) - (a.points || 0);
        if (pointDiff !== 0) return pointDiff;
        return (b.purse || 0) - (a.purse || 0);
      });

    return {
      qualified,
      disqualified,
      rankedTeams: [...qualified, ...disqualified],
    };
  }, [teams]);

  const winner = processed.qualified[0];

  const closeSquadModal = () => setSelectedTeam(null);

  const handleBackToHome = () => {
    if (winnerThemeAudioRef.current) {
      winnerThemeAudioRef.current.pause();
      try {
        winnerThemeAudioRef.current.currentTime = 0;
      } catch {
        // no-op
      }
    }
    if (winnerRetryCleanupRef.current) {
      winnerRetryCleanupRef.current();
      winnerRetryCleanupRef.current = null;
    }
    window.history.pushState({}, "", "/");
    window.dispatchEvent(new PopStateEvent("popstate"));
  };

  useEffect(() => {
    const cleanup = installGlobalAudioUnlock();
    return cleanup;
  }, []);

  const resolveWinnerThemeFile = (team) => {
    const key = String(team?.name || "")
      .trim()
      .toLowerCase();

    const map = {
      csk: "csk.mp3",
      mi: "mi.mp3",
      rcb: "rcb.mp3",
      kkr: "kkr.mp3",
      srh: "srh.mp3",
      rr: "rr.mp3",
      kxip: "kxip.mp3",
      dd: "dd.mp3",
    };

    return map[key] || null;
  };

  const ensureWinnerAudio = (track) => {
    if (!track) return null;
    if (!winnerThemeAudioRef.current) {
      if (window.__auctionWinnerAudio) {
        winnerThemeAudioRef.current = window.__auctionWinnerAudio;
      } else {
        winnerThemeAudioRef.current = new Audio();
        winnerThemeAudioRef.current.preload = "auto";
        winnerThemeAudioRef.current.volume = 0.75;
      }
    }

    const audio = winnerThemeAudioRef.current;
    const expectedSrc = audioUrl(track);
    if (audio.src !== expectedSrc) {
      audio.src = expectedSrc;
    }
    audio.preload = "auto";
    audio.volume = 0.75;
    return audio;
  };

  const playWinnerTheme = (winnerTeam) => {
    if (!winnerTeam) return;

    if (lastWinnerThemePlayedForRef.current === winnerTeam.id) return;
    const track = resolveWinnerThemeFile(winnerTeam);
    if (!track) return;

    const audio = ensureWinnerAudio(track);
    if (!audio) return;
    try {
      audio.currentTime = 0;
    } catch {
      // no-op
    }

    if (winnerRetryCleanupRef.current) {
      winnerRetryCleanupRef.current();
      winnerRetryCleanupRef.current = null;
    }

    audio.play().catch(() => {
      const retry = (event) => {
        const target = event?.target;
        if (
          target?.closest?.(".winner-popup-close") ||
          target?.closest?.(".winner-popup-rankings-btn")
        ) {
          return;
        }

        audio
          .play()
          .then(() => {
            if (winnerRetryCleanupRef.current) {
              winnerRetryCleanupRef.current();
              winnerRetryCleanupRef.current = null;
            }
          })
          .catch(() => {
            // keep listening for next valid gesture while popup is open
          });
      };

      const cleanup = () => {
        window.removeEventListener("pointerdown", retry, true);
        window.removeEventListener("keydown", retry, true);
        window.removeEventListener("touchstart", retry, true);
      };

      window.addEventListener("pointerdown", retry, true);
      window.addEventListener("keydown", retry, true);
      window.addEventListener("touchstart", retry, true);
      winnerRetryCleanupRef.current = cleanup;
    });

    lastWinnerThemePlayedForRef.current = winnerTeam.id;
  };

  const revealWinnerPopup = () => {
    setWinnerRevealed(false);
    setShowWinnerPopup(true);
  };

  const handleRevealWinner = () => {
    if (!winner) return;
    setWinnerRevealed(true);
    playWinnerTheme(winner);
  };

  useEffect(
    () => () => {
      if (winnerRetryCleanupRef.current) {
        winnerRetryCleanupRef.current();
        winnerRetryCleanupRef.current = null;
      }
    },
    [],
  );

  useEffect(() => {
    if (showWinnerPopup && !winnerPopupClosed) return;
    if (winnerRetryCleanupRef.current) {
      winnerRetryCleanupRef.current();
      winnerRetryCleanupRef.current = null;
    }
  }, [showWinnerPopup, winnerPopupClosed]);

  useEffect(() => {
    setShowWinnerPopup(false);
    setWinnerPopupClosed(false);
    setWinnerRevealed(false);
    if (!winner) return undefined;

    const popupAt = Number.isFinite(winnerPopupAt)
      ? winnerPopupAt
      : Date.now() + WINNER_POPUP_DELAY_MS;
    const delay = Math.max(0, popupAt - Date.now());

    if (delay <= 0) {
      revealWinnerPopup();
      return undefined;
    }

    const timeout = setTimeout(() => {
      revealWinnerPopup();
    }, delay);

    return () => clearTimeout(timeout);
  }, [winner?.id, winnerPopupAt]);

  useEffect(() => {
    if (!winner) return;
    const track = resolveWinnerThemeFile(winner);
    if (!track) return;

    const audio = ensureWinnerAudio(track);
    if (!audio) return;
    audio.load();
  }, [winner]);

  useEffect(() => {
    if (!selectedTeam) return;
    const fresh = (processed.rankedTeams || []).find(
      (team) => team.id === selectedTeam.id,
    );
    if (!fresh) {
      setSelectedTeam(null);
      return;
    }
    setSelectedTeam(fresh);
  }, [processed.rankedTeams, selectedTeam]);

  const roomCode = (room || "").toUpperCase();

  return (
    <div className="res">
      {showWinnerPopup && !winnerPopupClosed && winner && (
        <div className="overlay winner-overlay">
          <div
            className={`winner-card ${winnerRevealed ? "is-revealed" : ""}`}
            style={teamStyle(winner)}
          >
            <div className="winner-rays" aria-hidden="true" />
            <button
              className="icon-btn winner-popup-close"
              onClick={(e) => {
                e.stopPropagation();
                setWinnerPopupClosed(true);
              }}
              aria-label="Close winner popup"
            >
              <CloseIcon />
            </button>
            <div className="winner-body">
              <div
                className={`winner-phase ${winnerRevealed ? "is-hidden" : "is-visible"}`}
              >
                <img src={fileUrl("ipl.png")} alt="IPL" className="winner-ipl" />
                <h2 className="winner-title">
                  Results are <span className="gold-text">in.</span>
                </h2>
                <p className="winner-sub">Tap below to reveal the champion.</p>
                <button
                  className="btn btn-gold btn-block winner-popup-rankings-btn"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleRevealWinner();
                  }}
                >
                  Show Result
                </button>
              </div>

              <div
                className={`winner-phase ${winnerRevealed ? "is-visible" : "is-hidden"}`}
              >
                <p className="eyebrow winner-eyebrow">Champions of the auction</p>
                <TeamLogo team={winner} size={150} className="winner-logo" />
                <h2 className="winner-team">{teamFullName(winner)}</h2>
                <p className="winner-points num">
                  <span className="gold-text">{winner.points || 0}</span> pts
                </p>
                <button
                  className="btn btn-ghost btn-block winner-popup-rankings-btn"
                  onClick={(e) => {
                    e.stopPropagation();
                    setWinnerPopupClosed(true);
                  }}
                >
                  Show Rankings
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <header className="topbar">
        <Brand label="Results" />
        <button className="btn btn-ghost btn-sm" onClick={handleBackToHome}>
          <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
            <path
              d="M15 6l-6 6 6 6"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            />
          </svg>
          Back to Home
        </button>
      </header>

      <main className="res-main">
        <section className="res-head">
          <p className="eyebrow">
            Room <span className="res-code">{roomCode}</span>
          </p>
          <h1 className="res-title">
            Auction <span className="grad-text">results.</span>
          </h1>
        </section>

        {winner ? (
          <section className="res-champion" style={teamStyle(winner)}>
            <TeamLogo team={winner} size={96} />
            <div className="res-champion-text">
              <span className="eyebrow">Champion</span>
              <span className="res-champion-name">{teamFullName(winner)}</span>
              <span className="res-champion-meta num">
                {(winner.players || []).length} players ·{" "}
                {formatCr(winner.purse || 0)} left
              </span>
            </div>
            <div className="res-champion-pts">
              <span className="num gold-text">{winner.points || 0}</span>
              <small>points</small>
            </div>
          </section>
        ) : (
          <section className="res-champion is-empty">
            <div className="res-champion-text">
              <span className="eyebrow">No champion</span>
              <span className="res-champion-name">No team qualified</span>
              <span className="res-champion-meta">
                Every squad missed at least one rule.
              </span>
            </div>
          </section>
        )}

        <section className="res-table" aria-label="Final standings">
          <div className="res-row res-row-head" aria-hidden="true">
            <span>#</span>
            <span>Franchise</span>
            <span>Status</span>
            <span className="ta-r">Points</span>
            <span className="ta-r">Players</span>
            <span className="ta-r">Purse left</span>
            <span>Notes</span>
          </div>
          {processed.rankedTeams.map((team) => {
            const isQualified = team._evaluation.isQualified;
            const rank = isQualified
              ? processed.qualified.findIndex((t) => t.id === team.id) + 1
              : null;

            return (
              <button
                key={team.id}
                className={`res-row ${rank === 1 ? "is-first" : ""} ${!isQualified ? "is-dq" : ""}`}
                style={teamStyle(team)}
                onClick={() => setSelectedTeam(team)}
                title="View squad"
              >
                <span className="res-rank num">{isQualified ? rank : "DQ"}</span>
                <span className="res-team">
                  <TeamLogo team={team} size={36} />
                  <span className="res-team-text">
                    <span className="res-team-name">{team.name}</span>
                    <span className="res-team-full">{teamFullName(team)}</span>
                  </span>
                </span>
                <span className="res-status">
                  <span
                    className={`status-chip ${isQualified ? "is-ok" : "is-dq"}`}
                  >
                    {isQualified ? "Qualified" : "Disqualified"}
                  </span>
                </span>
                <span className="res-pts num ta-r">
                  {team.points || 0}
                  <small> pts</small>
                </span>
                <span className="res-players num ta-r">
                  {(team.players || []).length}
                  <small> players</small>
                </span>
                <span className="res-purse num ta-r">
                  {formatCr(team.purse || 0)}
                  <small> left</small>
                </span>
                <span className="res-notes">
                  {isQualified
                    ? "View squad"
                    : `Missed: ${team._evaluation.failures.join(", ")}`}
                </span>
              </button>
            );
          })}
        </section>
      </main>

      {selectedTeam && (
        <div className="overlay as-sheet" onClick={closeSquadModal}>
          <div
            className="sheet squad-sheet"
            role="dialog"
            aria-modal="true"
            aria-labelledby="squad-title"
            onClick={(e) => e.stopPropagation()}
            style={teamStyle(selectedTeam)}
          >
            <div className="sheet-handle" aria-hidden="true" />
            <div className="sheet-head squad-head">
              <div className="squad-head-main">
                <TeamLogo team={selectedTeam} size={56} />
                <div>
                  <h3 id="squad-title" className="sheet-title">
                    {selectedTeam.name} squad
                  </h3>
                  <p className="sheet-sub num">
                    {(selectedTeam.players || []).length} players ·{" "}
                    {selectedTeam.points || 0} pts ·{" "}
                    {formatCr(selectedTeam.purse || 0)} left
                  </p>
                </div>
              </div>
              <button
                className="icon-btn"
                onClick={closeSquadModal}
                aria-label="Close squad details"
              >
                <CloseIcon />
              </button>
            </div>

            <div className="squad-list">
              {(selectedTeam.players || []).length === 0 ? (
                <div className="picker-empty">No players purchased.</div>
              ) : (
                <>
                  <div className="squad-item squad-item-head" aria-hidden="true">
                    <span>#</span>
                    <span>Player</span>
                    <span>Role</span>
                    <span>Country</span>
                    <span className="ta-r">Price</span>
                    <span className="ta-r">Pts</span>
                  </div>
                  {(selectedTeam.players || []).map((player, idx) => (
                    <div
                      key={`${player.player_id || player.player_name}-${idx}`}
                      className="squad-item"
                    >
                      <span className="squad-no num">{idx + 1}</span>
                      <span className="squad-name">
                        {player.player_name || "Unknown"}
                        <span className="squad-sub">
                          {player.role || "—"} ·{" "}
                          {player.country || player.nationality || "—"}
                        </span>
                      </span>
                      <span className="squad-role">{player.role || "—"}</span>
                      <span className="squad-country">
                        {player.country || player.nationality || "—"}
                      </span>
                      <span className="squad-price num ta-r">
                        {formatCr(player.soldPrice || 0)}
                      </span>
                      <span className="squad-pts num ta-r">
                        {player.points || 0}
                      </span>
                    </div>
                  ))}
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Results;
