export function ActionIcon({
  action,
}: {
  action: 'edit' | 'delete' | 'generate-document' | 'download';
}) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {action === 'edit' ? (
        <>
          <path d="m16 3 5 5L8 21H3v-5L16 3Z" />
          <path d="m13 6 5 5" />
        </>
      ) : action === 'delete' ? (
        <>
          <path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15" />
          <path d="M10 10v7m4-7v7" />
        </>
      ) : action === 'generate-document' ? (
        <>
          <path d="M6 2h8l4 4v16H6Z" />
          <path d="M14 2v5h5M9 12h6M9 16h6" />
        </>
      ) : (
        <>
          <path d="M12 3v12m0 0 4-4m-4 4-4-4" />
          <path d="M5 19h14" />
        </>
      )}
    </svg>
  );
}
