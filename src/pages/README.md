# Page composition
The application shell and all ten working navigation views are composed in `src/App.tsx` so they share one encrypted local repository and a single unlock/session boundary. Reusable UI components are in `src/components`; domain-specific protocol and validation logic is in `src/modules`.
