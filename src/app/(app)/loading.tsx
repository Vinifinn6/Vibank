export default function AppSectionLoading() {
  return (
    <div
      aria-busy="true"
      aria-label="Carregando conteúdo"
      className="flex flex-col gap-section animate-pulse"
    >
      {/* Card principal de destaque */}
      <div className="rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-gutter-xl shadow-[var(--shadow-editorial)] flex flex-col gap-gutter-md">
        <div className="h-3.5 w-32 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high" />
        <div className="h-9 w-48 rounded-md bg-light-surface-container-high dark:bg-dark-surface-container-high" />
        <div className="h-2 w-full rounded-full bg-light-surface-container dark:bg-dark-surface-container-high" />
      </div>

      {/* Grade de cards secundarios */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
        <div className="rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-gutter-xl h-44 flex flex-col justify-between">
          <div className="h-4 w-36 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high" />
          <div className="flex flex-col gap-2">
            <div className="h-3 w-full rounded-full bg-light-surface-container dark:bg-dark-surface-container-high" />
            <div className="h-3 w-3/4 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high" />
          </div>
        </div>
        <div className="rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-gutter-xl h-44 flex flex-col justify-between">
          <div className="h-4 w-40 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high" />
          <div className="flex flex-col gap-2">
            <div className="h-3 w-full rounded-full bg-light-surface-container dark:bg-dark-surface-container-high" />
            <div className="h-3 w-2/3 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high" />
          </div>
        </div>
      </div>

      {/* Lista de registros */}
      <div className="rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
        {[1, 2, 3].map((row) => (
          <div key={row} className="flex items-center justify-between gap-4 py-1">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high shrink-0" />
              <div className="flex flex-col gap-1.5">
                <div className="h-3.5 w-32 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high" />
                <div className="h-2.5 w-20 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high" />
              </div>
            </div>
            <div className="h-4 w-20 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high" />
          </div>
        ))}
      </div>
    </div>
  );
}
