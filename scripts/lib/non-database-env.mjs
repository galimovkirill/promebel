// Fixtures must not inherit working database or administrator connections.
export function nonDatabaseEnvironment(source = process.env) {
  return Object.fromEntries(
    Object.entries(source).filter(
      ([name]) =>
        !/DATABASE|^PG|^ADMIN_|^E2E_|^PROMEBEL_DATABASE_|^API_PROXY_TARGET$/.test(
          name,
        ),
    ),
  );
}
