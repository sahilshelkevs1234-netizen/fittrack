# FitTrack

A frontend-only personal fitness and nutrition planner built with React, Vite, Tailwind CSS, React Router and Lucide React.

## Run locally

Use Node.js 20.19+ or 22.12+ (or a newer supported version).

```sh
npm install
npm run dev
```

Open the URL printed by Vite. The root opens the populated dashboard. Visit `/welcome` for the landing page, or use Logout in the sidebar.

For a production build:

```sh
npm run build
npm run preview
```

Run the data checks with `npm test`.

## Demo behavior

- Register to start a fresh local demo and complete personal details and goal selection.
- Login opens the current local demo with any valid email and nonempty password. Passwords are never saved.
- Food, water, workouts, profile changes and weight history are stored in the browser's localStorage. Registering replaces the current demo data.
- Use the diary date picker to view or edit past food entries. Removed food and workout entries can be restored with the undo button.
- Older demo summaries are converted to sample entries on first load after the update.
- To restore the original sample data, remove the `fittrack-demo-v1` key in the browser's site storage and reload.

This is a learning demonstration. It has no backend, database, real authentication, or external data services. Calorie targets are illustrative estimates, not medical advice.
