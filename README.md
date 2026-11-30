# IPL-with-friends

## Hosting

- Website (client/): Vercel at https://iplwithfriends.in, built on Node 24 with `REACT_APP_API_URL=https://iplwithfriends.onrender.com` (root directory `client`, install `npm install --legacy-peer-deps`).
- Game server (server/): Render web service `iplwithfriends` (Singapore, free plan) at https://iplwithfriends.onrender.com. A GitHub Actions ping keeps it awake.
