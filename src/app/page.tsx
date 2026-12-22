export default function Home() {
  const modules = [
    {
      name: "Horario semanal",
      detail: "Actividades de la familia, de lunes a domingo.",
    },
    {
      name: "Finanzas",
      detail: "Presupuesto del hogar, ahorros y deudas en pesos.",
    },
    {
      name: "Estudio bíblico",
      detail: "Programa semestral y temas por sesión.",
    },
  ];

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-8 px-5 py-10">
      <header className="flex flex-col gap-3">
        <p className="text-label font-medium tracking-[0.12em] text-muted-foreground uppercase">
          Panel familiar
        </p>
        <h1 className="font-serif text-display text-foreground">
          Nuestro hogar, en calma.
        </h1>
        <p className="text-body text-muted-foreground">
          Horario, finanzas y estudio bíblico reunidos en un solo lugar para
          nuestra familia.
        </p>
      </header>

      <section aria-labelledby="modulos-titulo" className="flex flex-col gap-3">
        <h2
          id="modulos-titulo"
          className="font-serif text-heading-sm text-foreground"
        >
          Módulos
        </h2>
        <ul className="flex flex-col gap-3">
          {modules.map((module) => (
            <li
              key={module.name}
              className="rounded-xl bg-card-neutral px-5 py-4"
            >
              <p className="text-body-lg text-on-surface">{module.name}</p>
              <p className="text-caption text-muted-foreground">
                {module.detail}
              </p>
            </li>
          ))}
        </ul>
      </section>

      <section className="rounded-xl bg-card-accent px-5 py-4 text-card-accent-fg">
        <p className="text-body-md">
          El acceso para la familia se habilitará muy pronto. El administrador
          creará cada cuenta.
        </p>
      </section>
    </main>
  );
}
