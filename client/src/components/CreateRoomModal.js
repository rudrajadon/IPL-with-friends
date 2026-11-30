import React, { useState } from "react";
import { CloseIcon, TeamPicker, initialsOf } from "../ui";

const CreateRoomModal = ({ teams, createRoom, closeModal, account }) => {
  const [teamId, setTeamId] = useState("");
  const canCreate = Boolean(account?.playerId && teamId);

  const handleCreateRoom = () => {
    if (account?.playerId && teamId) {
      createRoom({ playerId: account.playerId, teamId });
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
        aria-labelledby="create-room-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sheet-handle" aria-hidden="true" />
        <div className="sheet-head">
          <div>
            <p className="eyebrow">You&apos;ll be the host</p>
            <h2 id="create-room-title" className="sheet-title">
              Create a room
            </h2>
            <p className="sheet-sub">Pick the franchise you want to run.</p>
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
            <span className="field-label">Your franchise</span>
            <TeamPicker
              teams={teams}
              value={teamId}
              onChange={setTeamId}
              emptyText="Loading franchises..."
            />
          </div>
        </div>

        <div className="sheet-foot">
          <button className="btn btn-ghost" onClick={closeModal}>
            Cancel
          </button>
          <button
            className="btn btn-primary"
            onClick={handleCreateRoom}
            disabled={!canCreate}
          >
            Create Room
          </button>
        </div>
      </div>
    </div>
  );
};

export default CreateRoomModal;
