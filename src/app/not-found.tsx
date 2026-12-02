import Link from "next/link";

// Fallback for paths outside a locale (the middleware normally adds one).
export default function RootNotFound() {
  return (
    <html lang="en">
      <head>
        <title>Page not found</title>
      </head>
      <body style={{ fontFamily: "system-ui", padding: 32 }}>
        <main>
          <h1>Page not found</h1>
          <Link href="/en">Go to the home page</Link>
        </main>
      </body>
    </html>
  );
}
