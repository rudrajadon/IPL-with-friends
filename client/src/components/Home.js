import React, { useState, useEffect } from "react";
import { SignInButton, SignUpButton, UserButton } from "@clerk/clerk-react";
import CreateRoomModal from "./CreateRoomModal";
import JoinRoomModal from "./JoinRoomModal";
import { API_BASE_URL } from "../config";
import { Brand, TeamLogo } from "../ui";
import "./Home.css";

const Home = ({
  createRoom,
  joinRoom,
  account,
  clerkLoaded,
  clerkSignedIn,
}) => {
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showJoinModal, setShowJoinModal] = useState(false);
  const [teams, setTeams] = useState([]);
  const [authMode, setAuthMode] = useState("login");

  useEffect(() => {
    fetch(`${API_BASE_URL}/teams`)
      .then((res) => res.json())
      .then((data) => setTeams(Array.isArray(data) ? data : []))
      .catch(() => setTeams([]));
  }, []);

  // State for facts and animation
  const [factIndex, setFactIndex] = useState(0);
  const [isFading, setIsFading] = useState(false);

  // The fully updated facts array
  const iplFacts = [
    "Piyush Chawla bowled an astonishing 386 overs in his IPL career before bowling his very first no-ball.",
    "Pravin Tambe made his IPL debut at the age of 41 for Rajasthan Royals, despite never having played a single first-class match before.",
    "Only three players have ever taken a hat-trick and scored a century in the IPL: Rohit Sharma, Shane Watson, and Sunil Narine.",
    "Yashasvi Jaiswal holds the record for the fastest IPL fifty, smashing it in an unbelievable 13 balls against KKR in 2023.",
    "In the inaugural 2008 IPL Auction, MS Dhoni was the most expensive player at $1.5 million. Rishabh Pant holds the current all-time record, bought by LSG for a staggering ₹27 crore.",
    "The record for the most expensive uncapped player in IPL history belongs to Prashant Veer and Kartik Sharma, both bought by CSK for ₹14.20 crore ahead of the 2026 season.",
    "Sam Curran, Pat Cummins, and Mitchell Starc all broke the 'most expensive player' record within a single 12-month span between December 2022 and December 2023.",
    "Royal Challengers Bengaluru holds the record for the lowest team total in IPL history (49 all out) and held the highest (263) for 11 years until SRH broke it multiple times in 2024.",
    "Virat Kohli is the only player in IPL history to play for a single franchise from the very first season in 2008 to today.",
    "Chennai Super Kings didn't play for two years (2016-2017) and still hold the record for the most playoff appearances in history.",
    "The 18-year drought finally ended in 2025 when Royal Challengers Bengaluru won their first-ever IPL title, beating PBKS by just 6 runs in the final."
  ];

  // Rotate facts smoothly every 5 seconds
  useEffect(() => {
    const interval = setInterval(() => {
      // 1. Trigger the fade-out animation
      setIsFading(true);
      
      // 2. Wait 500ms (matching our CSS), swap the text, and fade back in
      setTimeout(() => {
        setFactIndex((prevIndex) => (prevIndex + 1) % iplFacts.length);
        setIsFading(false);
      }, 500); 
      
    }, 5000); 
    
    return () => clearInterval(interval);
  }, [iplFacts.length]);

  const firstName = String(account?.username || "").split(" ")[0];

  return (
    <div className="home">
      {showCreateModal && (
        <CreateRoomModal
          teams={teams}
          account={account}
          createRoom={(data) => createRoom(data)}
          closeModal={() => setShowCreateModal(false)}
        />
      )}
      {showJoinModal && (
        <JoinRoomModal
          account={account}
          joinRoom={(data) => joinRoom(data)}
          closeModal={() => setShowJoinModal(false)}
        />
      )}

      <header className="topbar home-topbar">
        <Brand label="Auction" />
        <div className="topbar-right">
          {account?.playerId && (
            <div className="home-user">
              <UserButton afterSignOutUrl="/" />
            </div>
          )}
        </div>
      </header>

      <main className="home-main">
        <section className="home-hero">
          <span className="pill home-kicker">
            <span className="live-dot" aria-hidden="true" />
            Live auction with your friends
          </span>

          <h1 className="home-title">
            Build your dream <span className="grad-text">IPL&nbsp;squad.</span>
          </h1>

          <p className="home-sub">
            Create a private room, pick your franchise and outbid your friends
            in a real-time auction. Every rupee of your{" "}
            <span className="gold-text home-sub-strong">₹100 Cr</span> purse
            counts.
          </p>

        </section>

        <section className="home-panel">
          {!account?.playerId ? (
            <div className="home-auth">
              <p className="eyebrow">Account</p>
              <h2 className="home-panel-title">
                {authMode === "login" ? "Log in to play" : "Create your account"}
              </h2>
              <p className="home-panel-sub">
                {authMode === "login"
                  ? "Sign in to create a room or rejoin one you were in."
                  : "Set up a player profile in a few seconds."}
              </p>

              <div className="segmented" role="tablist">
                <button
                  role="tab"
                  aria-selected={authMode === "login"}
                  className={authMode === "login" ? "is-active" : ""}
                  onClick={() => setAuthMode("login")}
                >
                  Log in
                </button>
                <button
                  role="tab"
                  aria-selected={authMode === "register"}
                  className={authMode === "register" ? "is-active" : ""}
                  onClick={() => setAuthMode("register")}
                >
                  Create account
                </button>
              </div>

              <div className="home-auth-action">
                {!clerkLoaded && (
                  <div className="home-loading">
                    <span className="spinner" aria-hidden="true" />
                    Loading sign-in
                  </div>
                )}
                {clerkLoaded &&
                  !clerkSignedIn &&
                  (authMode === "login" ? (
                    <SignInButton mode="modal">
                      <button className="btn btn-gold btn-block">Sign in</button>
                    </SignInButton>
                  ) : (
                    <SignUpButton mode="modal">
                      <button className="btn btn-gold btn-block">
                        Create account
                      </button>
                    </SignUpButton>
                  ))}
                {clerkLoaded && clerkSignedIn && (
                  <div className="home-loading">
                    <span className="spinner" aria-hidden="true" />
                    Getting your profile ready
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="home-actions">
              <p className="eyebrow">Ready when you are</p>
              <h2 className="home-panel-title">
                {firstName ? `Welcome, ${firstName}` : "Welcome back"}
              </h2>
              <p className="home-panel-sub">
                Host a new auction or jump into a friend&apos;s room.
              </p>
              <div className="home-buttons">
                <button
                  className="btn btn-gold btn-block"
                  onClick={() => setShowCreateModal(true)}
                >
                  Create Room
                </button>
                <button
                  className="btn btn-ghost btn-block"
                  onClick={() => setShowJoinModal(true)}
                >
                  Join Room
                </button>
              </div>
            </div>
          )}

          <figure className="home-fact">
            <figcaption className="eyebrow">Did you know?</figcaption>
            <blockquote
              className={`home-fact-text ${isFading ? "fade-out" : "fade-in"}`}
            >
              {iplFacts[factIndex]}
            </blockquote>
          </figure>
        </section>

        <ol className="home-steps">
          <li>
            <span className="home-step-no">01</span>
            <span className="home-step-text">
              <strong>Open a room</strong>
              Share a six-letter code
            </span>
          </li>
          <li>
            <span className="home-step-no">02</span>
            <span className="home-step-text">
              <strong>Pick a franchise</strong>
              Eight teams, one owner each
            </span>
          </li>
          <li>
            <span className="home-step-no">03</span>
            <span className="home-step-text">
              <strong>Bid live</strong>
              Build a 15-player squad
            </span>
          </li>
        </ol>
      </main>

      {teams.length > 0 && (
        <footer className="home-franchises">
          <p className="eyebrow">Eight franchises · ₹100 Cr each</p>
          <div className="home-logos">
            {teams.map((team) => (
              <TeamLogo key={team.id} team={team} size={44} />
            ))}
          </div>
        </footer>
      )}
    </div>
  );
};

export default Home;
