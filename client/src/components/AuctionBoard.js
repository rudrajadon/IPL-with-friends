import React, { useState, useEffect, useRef } from "react";
import { audioUrl, fileUrl } from "../config";
import {
  Brand,
  CopyIcon,
  TeamLogo,
  isPlaceholderImage,
  teamStyle,
} from "../ui";
import "./AuctionRoom.css";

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

const AuctionBoard = ({ socket, room, initialRoomState }) => {
  const [roomState, setRoomState] = useState(initialRoomState);
  const [currentPlayer, setCurrentPlayer] = useState(
    initialRoomState?.currentPlayer || null,
  );
  const [highestBid, setHighestBid] = useState(null);
  const [timeLeft, setTimeLeft] = useState(null);
  const [isPaused, setIsPaused] = useState(initialRoomState?.paused || false);
  const [pauseMessage, setPauseMessage] = useState("");
  const [expandedTeamId, setExpandedTeamId] = useState(null);
  const [copiedRoom, setCopiedRoom] = useState(false);
  const [lotActionLoading, setLotActionLoading] = useState(false);
  const [recentBids, setRecentBids] = useState(
    initialRoomState?.recentBids || [],
  );
  const [lotResultPopup, setLotResultPopup] = useState(null);
  const [pendingLotResult, setPendingLotResult] = useState(null);
  const [pendingNextPlayer, setPendingNextPlayer] = useState(null);
  const [isQuickTimerReset, setIsQuickTimerReset] = useState(false);
  const lotResultPopupRef = useRef(null);
  const pendingLotResultRef = useRef(null);
  const currentPlayerRef = useRef(initialRoomState?.currentPlayer || null);
  const quickResetTimeoutRef = useRef(null);
  const popupStartTimeoutRef = useRef(null);
  const lotActionTimeoutRef = useRef(null);
  const previousTimeRef = useRef(
    typeof initialRoomState?.timerSeconds === "number"
      ? initialRoomState.timerSeconds
      : null,
  );
  const auctionStartAudioRef = useRef(null);
  const lastAuctionStartPlayedAtRef = useRef(null);

  useEffect(() => {
    const cleanup = installGlobalAudioUnlock();
    return cleanup;
  }, []);

  const playWithRetryOnGesture = (audio) => {
    if (!audio) return;
    audio.play().catch(() => {
      const retry = () => {
        document.removeEventListener("pointerdown", retry);
        document.removeEventListener("keydown", retry);
        audio.play().catch(() => {});
      };

      document.addEventListener("pointerdown", retry, { once: true });
      document.addEventListener("keydown", retry, { once: true });
    });
  };

  function formatCr(amount = 0) {
    return `₹${(Number(amount || 0) / 10000000).toFixed(2)} Cr`;
  }

  useEffect(() => {
    lotResultPopupRef.current = lotResultPopup;
  }, [lotResultPopup]);

  useEffect(() => {
    pendingLotResultRef.current = pendingLotResult;
  }, [pendingLotResult]);

  useEffect(() => {
    currentPlayerRef.current = currentPlayer;
  }, [currentPlayer]);

  useEffect(() => {
    if (typeof timeLeft !== "number") return undefined;

    const previous = previousTimeRef.current;
    previousTimeRef.current = timeLeft;

    if (typeof previous !== "number") return undefined;
    if (timeLeft <= previous) return undefined;

    setIsQuickTimerReset(true);
    if (quickResetTimeoutRef.current) {
      clearTimeout(quickResetTimeoutRef.current);
    }
    quickResetTimeoutRef.current = setTimeout(() => {
      setIsQuickTimerReset(false);
      quickResetTimeoutRef.current = null;
    }, 220);

    return undefined;
  }, [timeLeft]);

  useEffect(
    () => () => {
      if (quickResetTimeoutRef.current) {
        clearTimeout(quickResetTimeoutRef.current);
      }
      if (popupStartTimeoutRef.current) {
        clearTimeout(popupStartTimeoutRef.current);
      }
      if (lotActionTimeoutRef.current) {
        clearTimeout(lotActionTimeoutRef.current);
      }
    },
    [],
  );

  useEffect(() => {
    const startAt = Number(roomState?.auctionStartSoundAt);
    if (!Number.isFinite(startAt)) return;
    if (lastAuctionStartPlayedAtRef.current === startAt) return;

    if (!auctionStartAudioRef.current) {
      auctionStartAudioRef.current = new Audio(audioUrl("ipl-start.mp3"));
      auctionStartAudioRef.current.preload = "auto";
      auctionStartAudioRef.current.volume = 0.7;
    }

    const audio = auctionStartAudioRef.current;
    const fire = () => {
      lastAuctionStartPlayedAtRef.current = startAt;
      try {
        audio.currentTime = 0;
      } catch {
        // no-op
      }
      playWithRetryOnGesture(audio);
    };

    const delay = Math.max(0, startAt - Date.now());
    const timer = setTimeout(fire, delay);
    return () => clearTimeout(timer);
  }, [roomState?.auctionStartSoundAt]);

  useEffect(() => {
    const handleRoomUpdate = (updatedRoom) => {
      setRoomState(updatedRoom);
      setLotActionLoading(false);
      const nextFromRoom = updatedRoom.currentPlayer || null;
      const activePopup =
        lotResultPopupRef.current || pendingLotResultRef.current;
      const shownPlayerId = currentPlayerRef.current?.player_id;
      const nextPlayerId = nextFromRoom?.player_id;

      if (activePopup && shownPlayerId !== nextPlayerId) {
        setPendingNextPlayer(nextFromRoom);
      } else {
        setCurrentPlayer(nextFromRoom);
      }
      if (activePopup) {
        setTimeLeft(0);
      } else {
        setTimeLeft(
          typeof updatedRoom?.timerSeconds === "number"
            ? updatedRoom.timerSeconds
            : null,
        );
      }
      if (Array.isArray(updatedRoom?.recentBids)) {
        setRecentBids(updatedRoom.recentBids);
      }
      if (updatedRoom?.activeBid) {
        const bidTeam = (updatedRoom.teams || []).find(
          (team) => team.id === updatedRoom.activeBid.teamId,
        );
        setHighestBid(
          bidTeam
            ? {
                team: bidTeam,
                amount: updatedRoom.activeBid.amount,
              }
            : null,
        );
      } else {
        setHighestBid(null);
      }

      if (typeof updatedRoom.paused === "boolean") {
        setIsPaused(updatedRoom.paused);
        if (updatedRoom.paused) {
          setPauseMessage("Auction paused by admin");
        }
      }
    };

    const handleNextPlayer = (player) => {
      setLotActionLoading(false);
      if (lotResultPopupRef.current || pendingLotResultRef.current) {
        setPendingNextPlayer(player || null);
        return;
      }
      setCurrentPlayer(player || null);
      setHighestBid(null);
      setRecentBids([]);
    };

    const handleNewBid = (bid) => {
      setHighestBid(bid);
      setRecentBids((prev) => {
        const next = [
          ...prev,
          {
            teamId: bid?.team?.id,
            teamName: bid?.team?.name,
            amount: bid?.amount,
            placedAt: Date.now(),
          },
        ];
        return next.slice(-5);
      });
    };

    const handleAuctionTick = (payload) => {
      if (lotResultPopupRef.current || pendingLotResultRef.current) {
        setTimeLeft(0);
        return;
      }
      if (typeof payload?.seconds === "number") {
        setTimeLeft(payload.seconds);
      }
    };

    const handleAuctionPaused = (payload) => {
      const message =
        typeof payload === "string"
          ? payload
          : payload?.message || "Auction paused by admin";
      const sharedRemainingMs =
        typeof payload === "object" && typeof payload?.remainingMs === "number"
          ? Math.max(0, payload.remainingMs)
          : Math.max(0, ((timeLeft ?? 15) - 0.1) * 1000);

      setIsPaused(true);
      setPauseMessage(message);
      setTimeLeft(Math.ceil(sharedRemainingMs / 1000));
    };

    const handleAuctionResumed = () => {
      setIsPaused(false);
      setPauseMessage("");
    };

    const handlePlayerSold = ({ team, player, amount }) => {
      setLotActionLoading(false);
      setTimeLeft(0);
      setPendingLotResult({
        type: "sold",
        playerName: player?.player_name || "Player",
        teamName: team?.name || "Team",
        teamLogo: team?.logo || null,
        amount: Number(amount) || 0,
      });
    };

    const handlePlayerUnsold = ({ player }) => {
      setLotActionLoading(false);
      setTimeLeft(0);
      setPendingLotResult({
        type: "unsold",
        playerName: player?.player_name || "Player",
      });
    };

    socket.on("updateRoom", handleRoomUpdate);
    socket.on("nextPlayer", handleNextPlayer);
    socket.on("newBid", handleNewBid);
    socket.on("auctionTick", handleAuctionTick);
    socket.on("auctionPaused", handleAuctionPaused);
    socket.on("auctionResumed", handleAuctionResumed);
    socket.on("playerSold", handlePlayerSold);
    socket.on("playerUnsold", handlePlayerUnsold);

    return () => {
      socket.off("updateRoom", handleRoomUpdate);
      socket.off("nextPlayer", handleNextPlayer);
      socket.off("newBid", handleNewBid);
      socket.off("auctionTick", handleAuctionTick);
      socket.off("auctionPaused", handleAuctionPaused);
      socket.off("auctionResumed", handleAuctionResumed);
      socket.off("playerSold", handlePlayerSold);
      socket.off("playerUnsold", handlePlayerUnsold);
    };
  }, [socket]);

  useEffect(() => {
    if (!pendingLotResult) return undefined;
    if (timeLeft !== 0) return undefined;

    if (popupStartTimeoutRef.current) {
      clearTimeout(popupStartTimeoutRef.current);
    }

    popupStartTimeoutRef.current = setTimeout(() => {
      setLotResultPopup(pendingLotResult);
      setPendingLotResult(null);
      popupStartTimeoutRef.current = null;
    }, 1050);

    return () => {
      if (popupStartTimeoutRef.current) {
        clearTimeout(popupStartTimeoutRef.current);
      }
    };
  }, [pendingLotResult, timeLeft]);

  useEffect(() => {
    if (!lotResultPopup) return undefined;
    const timeout = setTimeout(() => {
      setLotResultPopup(null);
    }, 3000);
    return () => clearTimeout(timeout);
  }, [lotResultPopup]);

  useEffect(() => {
    if (lotResultPopup || pendingLotResult || !pendingNextPlayer) return;
    setCurrentPlayer(pendingNextPlayer);
    setHighestBid(null);
    setRecentBids([]);
    setPendingNextPlayer(null);
  }, [lotResultPopup, pendingLotResult, pendingNextPlayer]);

  useEffect(() => {
    setRoomState(initialRoomState);
    const incomingPlayer = initialRoomState?.currentPlayer || null;
    const activePopup =
      lotResultPopupRef.current || pendingLotResultRef.current;
    const shownPlayerId = currentPlayerRef.current?.player_id;
    const incomingPlayerId = incomingPlayer?.player_id;

    if (activePopup && shownPlayerId !== incomingPlayerId) {
      setPendingNextPlayer(incomingPlayer);
    } else {
      setCurrentPlayer(incomingPlayer);
    }
    setIsPaused(Boolean(initialRoomState?.paused));
    if (activePopup) {
      setTimeLeft(0);
    } else {
      setTimeLeft(
        typeof initialRoomState?.timerSeconds === "number"
          ? initialRoomState.timerSeconds
          : null,
      );
    }
    if (Array.isArray(initialRoomState?.recentBids)) {
      setRecentBids(initialRoomState.recentBids);
    }
    if (initialRoomState?.activeBid) {
      const bidTeam = (initialRoomState.teams || []).find(
        (team) => team.id === initialRoomState.activeBid.teamId,
      );
      setHighestBid(
        bidTeam
          ? {
              team: bidTeam,
              amount: initialRoomState.activeBid.amount,
            }
          : null,
      );
    } else {
      setHighestBid(null);
    }
  }, [initialRoomState]);

  const resolveMyTeam = () => {
    const byOwner = roomState?.teams?.find((t) => t.owner === socket.id);
    if (byOwner) return byOwner;

    const userTeamId = Number(
      roomState?.users?.[socket.id]?.team?.id ||
        roomState?.users?.[socket.id]?.teamId,
    );

    if (Number.isFinite(userTeamId)) {
      return roomState?.teams?.find((t) => t.id === userTeamId) || null;
    }

    return null;
  };

  const placeBid = (amount) => {
    const team = resolveMyTeam();
    if (!team) {
      console.warn("Cannot place bid: no team mapped for current socket");
      return;
    }
    socket.emit("bid", { roomId: room, teamId: team.id, amount });
  };

  const placeOpeningBid = () => {
    if (highestBid || !currentPlayer) return;
    const openingAmount = Number(currentPlayer.base_price) || 0;
    if (openingAmount <= 0) return;
    placeBid(openingAmount);
  };

  const sellPlayer = () => {
    if (highestBid) {
      socket.emit("sellPlayer", {
        roomId: room,
        teamId: highestBid.team.id,
        amount: highestBid.amount,
      });
    }
  };

  const pauseAuction = () => {
    setIsPaused(true);
    socket.emit("stopAuction", { roomId: room });
  };

  const resumeAuction = () => {
    setIsPaused(false);
    socket.emit("resumeAuction", room);
  };

  const endAuctionNow = () => {
    if (!room || !isAdmin) return;
    const confirmed = window.confirm(
      "Are you sure you want to end the auction now? This action will immediately move everyone to results.",
    );
    if (!confirmed) return;
    socket.emit("endAuctionNow", { roomId: room });
  };

  const handleLotAction = () => {
    if (!room || lotActionLoading) return;
    const action = highestBid ? "withdraw" : "skip";
    setLotActionLoading(true);
    if (lotActionTimeoutRef.current) {
      clearTimeout(lotActionTimeoutRef.current);
    }

    socket.emit("lotAction", { roomId: room, action }, () => {
      setLotActionLoading(false);
      if (lotActionTimeoutRef.current) {
        clearTimeout(lotActionTimeoutRef.current);
        lotActionTimeoutRef.current = null;
      }
    });

    lotActionTimeoutRef.current = setTimeout(() => {
      setLotActionLoading(false);
      lotActionTimeoutRef.current = null;
    }, 1200);
  };

  const copyRoomCode = async () => {
    try {
      await navigator.clipboard.writeText(room || "");
      setCopiedRoom(true);
      setTimeout(() => setCopiedRoom(false), 1200);
    } catch (err) {
      console.error("Failed to copy room code", err);
    }
  };

  if (!roomState) {
    return (
      <div className="screen-loading">
        <span className="spinner" aria-hidden="true" />
        Entering the war room
      </div>
    );
  }

  const isAdmin = roomState?.admin === socket.id;
  const auctionActive = !isPaused;
  const hasActiveBid = Boolean(highestBid);
  const displayedBid = highestBid?.amount ?? currentPlayer?.base_price ?? 0;
  const highestBidderName = highestBid?.team?.name ?? "Unknown Team";
  const highestBidLogo = highestBid?.team?.logo || null;
  const playerImageRaw =
    currentPlayer?.image ||
    currentPlayer?.photo ||
    currentPlayer?.img ||
    currentPlayer?.player_image ||
    currentPlayer?.image_url ||
    "";
  const defaultAvatarSrc = `https://ui-avatars.com/api/?name=${encodeURIComponent(
    currentPlayer?.player_name || "Player",
  )}&background=334155&color=ffffff&size=256`;
  const playerImageSrc = playerImageRaw
    ? /^https?:\/\//i.test(String(playerImageRaw))
      ? String(playerImageRaw)
      : `${fileUrl(encodeURI(String(playerImageRaw)))}`
    : defaultAvatarSrc;
  const playerInitials = (currentPlayer?.player_name || "?")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || "")
    .join("");
  const visibleRecentBids =
    recentBids.length > 0
      ? recentBids
      : highestBid
        ? [
            {
              teamName: highestBid?.team?.name,
              amount: highestBid?.amount,
              placedAt: Date.now(),
            },
          ]
        : [];
  const displayedRecentBids = [...visibleRecentBids].slice(-5).reverse();
  const timerPercent =
    timeLeft !== null ? Math.min(100, Math.max(0, (timeLeft / 15) * 100)) : 0;

  const myTeam = resolveMyTeam();
  const isHighestBidder = Boolean(
    highestBid && myTeam && highestBid.team?.id === myTeam.id,
  );
  const normalizeCountry = (value = "") =>
    String(value || "")
      .trim()
      .toLowerCase();
  const isIndianCountry = (value = "") => normalizeCountry(value) === "india";
  const myForeignPlayersCount = (myTeam?.players || []).filter((player) => {
    const playerCountry = player?.country || player?.nationality || "";
    return !isIndianCountry(playerCountry);
  }).length;
  const currentPlayerCountry =
    currentPlayer?.country || currentPlayer?.nationality || "";
  const isCurrentPlayerForeign =
    Boolean(currentPlayer) && !isIndianCountry(currentPlayerCountry);
  const hasReachedForeignLimit =
    isCurrentPlayerForeign && myForeignPlayersCount >= 6;
  const hasCompletedSquad = (myTeam?.players || []).length >= 15;
  const myTeamPurse = Number(myTeam?.purse) || 0;
  const openingAmount = Number(currentPlayer?.base_price) || 0;
  const nextBid25 = (highestBid?.amount || 0) + 2500000;
  const nextBid50 = (highestBid?.amount || 0) + 5000000;
  const nextBid100 = (highestBid?.amount || 0) + 10000000;

  const canBidCommon = Boolean(currentPlayer) && !isPaused && Boolean(myTeam);
  const canPlaceOpeningBid =
    canBidCommon && openingAmount > 0 && openingAmount <= myTeamPurse;
  const canBid25 = canBidCommon && hasActiveBid && nextBid25 <= myTeamPurse;
  const canBid50 = canBidCommon && hasActiveBid && nextBid50 <= myTeamPurse;
  const canBid100 = canBidCommon && hasActiveBid && nextBid100 <= myTeamPurse;

  const activeTeams = (roomState.teams || []).filter((t) => Boolean(t.owner));
  const participantCount = roomState?.participantCount || activeTeams.length;
  const skipCount = roomState?.skipCount || 0;
  const withdrawCount = roomState?.withdrawCount || 0;
  const lotActionLabel = highestBid ? "Withdraw" : "Skip";

  const rankedTeams = [...activeTeams].sort(
    (a, b) => (b.points || 0) - (a.points || 0),
  );
  let lastPoints = null;
  let lastRank = 0;
  const rankedWithPositions = rankedTeams.map((team, idx) => {
    const currentPoints = team.points || 0;
    if (idx === 0) {
      lastRank = 1;
      lastPoints = currentPoints;
      return { ...team, _rank: lastRank };
    }

    if (currentPoints === lastPoints) {
      return { ...team, _rank: lastRank };
    }

    lastRank = idx + 1;
    lastPoints = currentPoints;
    return { ...team, _rank: lastRank };
  });

  const toggleTeamExpansion = (teamId) => {
    setExpandedTeamId((prev) => (prev === teamId ? null : teamId));
  };

  const getRoleDotClass = (role = "") => {
    const normalized = String(role).toLowerCase();
    if (normalized.includes("all")) return "role-dot allrounder";
    if (normalized.includes("wk") || normalized.includes("wicket")) {
      return "role-dot wk";
    }
    if (normalized.includes("bowl")) return "role-dot bowler";
    return "role-dot batsman";
  };

  const roleKey = getRoleDotClass(currentPlayer?.role).replace("role-dot ", "");
  const showPhoto = Boolean(playerImageRaw) && !isPlaceholderImage(playerImageRaw);
  const timerState = isPaused
    ? "paused"
    : timeLeft !== null && timeLeft <= 5
      ? "danger"
      : timeLeft !== null && timeLeft <= 10
        ? "warning"
        : "";
  const RING_RADIUS = 52;
  const ringCircumference = 2 * Math.PI * RING_RADIUS;
  const lotNumber = Number(roomState?.currentPlayerIndex);
  const myPlayers = myTeam?.players || [];

  const renderBidButtons = () => {
    if (hasCompletedSquad) {
      return (
        <div className="bid-note is-done">
          Squad complete. You&apos;re sitting the rest of this one out.
        </div>
      );
    }
    if (hasReachedForeignLimit) {
      return (
        <div className="bid-note is-warn">
          Overseas limit reached. You can only buy 6 overseas players.
        </div>
      );
    }
    if (hasActiveBid) {
      return (
        <>
          <button
            className="bid-btn"
            onClick={() => placeBid(nextBid25)}
            disabled={!canBid25}
          >
            <span className="bid-btn-inc">+25 L</span>
            <span className="bid-btn-to num">{formatCr(nextBid25)}</span>
          </button>
          <button
            className="bid-btn"
            onClick={() => placeBid(nextBid50)}
            disabled={!canBid50}
          >
            <span className="bid-btn-inc">+50 L</span>
            <span className="bid-btn-to num">{formatCr(nextBid50)}</span>
          </button>
          <button
            className="bid-btn is-primary"
            onClick={() => placeBid(nextBid100)}
            disabled={!canBid100}
          >
            <span className="bid-btn-inc">+1 Cr</span>
            <span className="bid-btn-to num">{formatCr(nextBid100)}</span>
          </button>
        </>
      );
    }
    return (
      <button
        className="bid-btn is-primary is-opening"
        onClick={placeOpeningBid}
        disabled={!canPlaceOpeningBid}
      >
        <span className="bid-btn-inc">Bid</span>
        <span className="bid-btn-to num">at {formatCr(openingAmount)}</span>
      </button>
    );
  };

  return (
    <div className={`war ${isPaused ? "is-paused" : ""}`}>
      {roomState?.phase === "ended" && (
        <div className="overlay war-overlay">
          <div className="war-modal">
            <img src={fileUrl("ipl.png")} alt="IPL" className="war-modal-logo" />
            <h3 className="war-modal-title">
              Auction <span className="gold-text">ended</span>
            </h3>
            <p className="war-modal-sub">Final standings are being prepared.</p>
            <span className="pill">
              <span className="spinner" aria-hidden="true" />
              Heading to results
            </span>
          </div>
        </div>
      )}

      {lotResultPopup && (
        <div className="overlay lot-result-overlay">
          <div
            className={`stamp is-${lotResultPopup.type}`}
            style={teamStyle({ name: lotResultPopup.teamName })}
          >
            <span className="stamp-word">
              {lotResultPopup.type === "sold" ? "Sold" : "Unsold"}
            </span>
            {lotResultPopup.type === "sold" ? (
              <>
                <TeamLogo
                  team={{ name: lotResultPopup.teamName }}
                  logo={lotResultPopup.teamLogo || "ipl.png"}
                  size={104}
                  className="stamp-logo"
                />
                <span className="stamp-player">{lotResultPopup.playerName}</span>
                <span className="stamp-to">to {lotResultPopup.teamName}</span>
                <span className="stamp-amount num gold-text">
                  {formatCr(lotResultPopup.amount || 0)}
                </span>
              </>
            ) : (
              <>
                <span className="stamp-player">{lotResultPopup.playerName}</span>
                <span className="stamp-to">No bids this time</span>
              </>
            )}
          </div>
        </div>
      )}

      {isPaused && (
        <div className="overlay war-overlay">
          <div className="war-modal">
            <div className="pause-icon" aria-hidden="true">
              <span />
              <span />
            </div>
            <h3 className="war-modal-title">Auction paused</h3>
            <p className="war-modal-sub">
              {pauseMessage ||
                "The host has paused the auction. It will pick up from where it stopped."}
            </p>
            <span className="pill num">
              Resumes from 00:{String(timeLeft ?? 15).padStart(2, "0")}
            </span>
            {isAdmin && (
              <button onClick={resumeAuction} className="btn btn-gold btn-block">
                Resume Auction
              </button>
            )}
          </div>
        </div>
      )}

      <header className="topbar war-topbar">
        <div className="war-brand">
          <Brand label="War Room" />
          <span className={`live-chip ${isPaused ? "is-paused" : ""}`}>
            {!isPaused && <span className="live-dot" aria-hidden="true" />}
            {isPaused ? "Paused" : "Live"}
          </span>
        </div>
        <div className="topbar-right">
          <button
            className="code-pill"
            onClick={copyRoomCode}
            title="Copy room code"
          >
            <span className="code-pill-label">Room</span>
            <span className="code-pill-value">
              {copiedRoom ? "COPIED" : String(room || "").toUpperCase()}
            </span>
            <CopyIcon />
          </button>
          {isAdmin && (
            <>
              <button
                className="btn btn-ghost btn-sm"
                onClick={auctionActive ? pauseAuction : resumeAuction}
              >
                {auctionActive ? "Pause" : "Resume"}
              </button>
              <button
                className="btn btn-danger btn-sm"
                onClick={endAuctionNow}
                disabled={roomState?.phase === "ended"}
                aria-label="End Auction"
              >
                <span>
                  End<span className="hide-sm"> auction</span>
                </span>
              </button>
            </>
          )}
        </div>
      </header>

      <main className="war-main">
        <section className="war-stage">
          <div className="lot" style={teamStyle(highestBid?.team)}>
            <div className="lot-tags">
              <span className="pill">
                Lot {Number.isFinite(lotNumber) ? lotNumber + 1 : "—"}
              </span>
              {currentPlayer && isCurrentPlayerForeign && (
                <span className="pill pill-overseas">Overseas</span>
              )}
              {currentPlayer && !isCurrentPlayerForeign && (
                <span className="pill">Indian</span>
              )}
            </div>

            {currentPlayer ? (
              <div className="lot-player" key={currentPlayer.player_id}>
                <div className={`lot-avatar role-${roleKey}`}>
                  {showPhoto ? (
                    <img
                      src={playerImageSrc}
                      alt={currentPlayer.player_name}
                      onError={(e) => {
                        e.currentTarget.style.display = "none";
                      }}
                    />
                  ) : null}
                  <span className="lot-avatar-initials">{playerInitials}</span>
                </div>
                <div className="lot-player-text">
                  <span className={`lot-role role-${roleKey}`}>
                    {currentPlayer.role || "Player"}
                  </span>
                  <h2 className="lot-name">{currentPlayer.player_name}</h2>
                  <p className="lot-meta">
                    {currentPlayer.country ||
                      currentPlayer.nationality ||
                      "Unknown country"}
                    <span aria-hidden="true">·</span>
                    Base {formatCr(currentPlayer.base_price)}
                  </p>
                </div>
                <div className="lot-points">
                  <span className="lot-points-value num">
                    {currentPlayer.points || 0}
                  </span>
                  <span className="lot-points-unit">pts</span>
                </div>
              </div>
            ) : (
              <div className="lot-player">
                <div className="lot-player-text">
                  <h2 className="lot-name">Awaiting player</h2>
                  <p className="lot-meta">The next lot will appear here.</p>
                </div>
              </div>
            )}

            <div className="lot-board">
              <div className="lot-bid">
                <span className="eyebrow">
                  {hasActiveBid ? "Current bid" : "Base price"}
                </span>
                <span className="lot-bid-amount num" key={displayedBid}>
                  {formatCr(displayedBid)}
                </span>
                <span
                  className={`lot-bidder ${isHighestBidder ? "is-you" : ""}`}
                >
                  {hasActiveBid ? (
                    <>
                      <TeamLogo
                        team={highestBid?.team}
                        logo={highestBidLogo}
                        size={26}
                      />
                      {isHighestBidder
                        ? "You're leading"
                        : `${highestBidderName} leads`}
                    </>
                  ) : (
                    "No bids yet"
                  )}
                </span>
              </div>

              <div className={`lot-timer ${timerState}`}>
                <svg viewBox="0 0 120 120" aria-hidden="true">
                  <circle className="ring-track" cx="60" cy="60" r={RING_RADIUS} />
                  <circle
                    className="ring-fill"
                    cx="60"
                    cy="60"
                    r={RING_RADIUS}
                    strokeDasharray={ringCircumference}
                    strokeDashoffset={
                      ringCircumference * (1 - timerPercent / 100)
                    }
                    style={{
                      transition: isQuickTimerReset
                        ? "stroke-dashoffset 0.22s ease-out, stroke 0.3s ease"
                        : "stroke-dashoffset 1s linear, stroke 0.3s ease",
                    }}
                  />
                </svg>
                <div className="lot-timer-text">
                  <span className="lot-timer-value num">
                    {isPaused ? "II" : timeLeft !== null ? timeLeft : "--"}
                  </span>
                  <span className="lot-timer-unit">
                    {isPaused ? "paused" : "sec"}
                  </span>
                </div>
              </div>
            </div>

            <div className="lot-history">
              <span className="eyebrow">Last bids</span>
              {displayedRecentBids.length === 0 ? (
                <p className="lot-history-empty">
                  Bids will show up here as they come in.
                </p>
              ) : (
                <ul className="lot-history-list">
                  {displayedRecentBids.map((bid, index) => {
                    const bidTeam = (roomState.teams || []).find(
                      (t) =>
                        t.id === (bid.teamId || bid.team?.id) ||
                        t.name === (bid.teamName || bid.team?.name),
                    );
                    return (
                      <li
                        key={`${bid.teamId || bid.team?.id || "team"}-${bid.amount}-${bid.placedAt || index}`}
                        className={index === 0 ? "is-latest" : ""}
                      >
                        <TeamLogo team={bidTeam} size={22} />
                        <span className="lot-history-team">
                          {bid.teamName || bid.team?.name || "Unknown team"}
                        </span>
                        <span className="lot-history-amount num">
                          {formatCr(Number(bid.amount) || 0)}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>

          <div className="bid-dock">
            {myTeam && (
              <div className="my-strip" style={teamStyle(myTeam)}>
                <TeamLogo team={myTeam} size={30} />
                <div className="my-strip-text">
                  <span className="my-strip-purse num">
                    {formatCr(myTeamPurse)}
                    <small> left</small>
                  </span>
                  <span className="my-strip-meta num">
                    {myPlayers.length}/15 players · {myForeignPlayersCount}/6
                    overseas
                  </span>
                </div>
              </div>
            )}
            <div className="bid-row">
              {renderBidButtons()}
              <button
                className="bid-btn is-quiet"
                onClick={handleLotAction}
                disabled={!currentPlayer || isPaused || isHighestBidder}
              >
                <span className="bid-btn-inc">
                  {lotActionLoading ? "Wait..." : lotActionLabel}
                </span>
                <span className="bid-btn-to num">
                  {highestBid
                    ? `${withdrawCount}/${Math.max(1, participantCount - 1)} out`
                    : `${skipCount}/${Math.max(1, participantCount)} skipped`}
                </span>
              </button>
            </div>
          </div>
        </section>

        <aside className="war-side">
          <div className="side-head">
            <h2 className="side-title">Live standings</h2>
            <span className="eyebrow">Tap a team for its squad</span>
          </div>
          <ol className="standings">
            {rankedWithPositions.map((team) => {
              const expanded = expandedTeamId === team.id;
              const isMine = myTeam?.id === team.id;
              const count = (team.players || []).length;
              return (
                <li
                  key={team.id}
                  className={`standing ${isMine ? "is-mine" : ""} ${expanded ? "is-open" : ""}`}
                  style={teamStyle(team)}
                >
                  <button
                    className="standing-row"
                    onClick={() => toggleTeamExpansion(team.id)}
                    aria-expanded={expanded}
                  >
                    <span className="standing-rank num">{team._rank}</span>
                    <TeamLogo team={team} size={34} />
                    <span className="standing-main">
                      <span className="standing-name">
                        {team.name}
                        {isMine && <span className="standing-you">You</span>}
                      </span>
                      <span className="standing-meta num">
                        {formatCr(team.purse)} left · {count}/15
                      </span>
                      <span className="standing-bar" aria-hidden="true">
                        <span
                          style={{
                            width: `${Math.min(100, (count / 15) * 100)}%`,
                          }}
                        />
                      </span>
                    </span>
                    <span className="standing-pts num">
                      {team.points || 0}
                      <small>pts</small>
                    </span>
                    <svg
                      className="standing-chev"
                      viewBox="0 0 24 24"
                      width="16"
                      height="16"
                      aria-hidden="true"
                    >
                      <path
                        d="M9 6l6 6-6 6"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                      />
                    </svg>
                  </button>
                  {expanded && (
                    <div className="standing-squad">
                      {count === 0 ? (
                        <p className="standing-empty">No players bought yet.</p>
                      ) : (
                        team.players.map((player) => (
                          <div
                            key={`${team.id}-${player.player_id}`}
                            className="squad-row"
                          >
                            <span className={getRoleDotClass(player.role)} />
                            <span className="squad-row-name">
                              {player.player_name}
                            </span>
                            <span className="squad-row-pts num">
                              {player.points || 0}
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
        </aside>
      </main>
    </div>
  );
};

export default AuctionBoard;
