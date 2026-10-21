export function ActionIcon({
  action,
}: {
  action:
    | 'edit'
    | 'delete'
    | 'generate-document'
    | 'download'
    | 'payments'
    | 'attachments';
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
      ) : action === 'payments' ? (
        <>
          <path d="M4 6h14a2 2 0 0 1 2 2v11H4a2 2 0 0 1-2-2V6Z" />
          <path d="M4 6V5a2 2 0 0 1 2-2h11v3" />
          <path d="M15 10h6v5h-6a2.5 2.5 0 0 1 0-5Z" />
          <path d="M16 12.5h.01" />
        </>
      ) : action === 'attachments' ? (
        <path d="m21.4 11.6-8.9 8.9a6 6 0 0 1-8.5-8.5l9.6-9.6a4 4 0 0 1 5.7 5.7l-9.6 9.6a2 2 0 0 1-2.8-2.8l8.9-8.9" />
      ) : (
        <>
          <path d="M12 3v12m0 0 4-4m-4 4-4-4" />
          <path d="M5 19h14" />
        </>
      )}
    </svg>
  );
}
