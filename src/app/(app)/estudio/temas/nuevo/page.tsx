import type { Metadata } from "next";
import { Suspense } from "react";

import { StudyPageHeader } from "@/components/study/page-header";
import { StudySkeleton } from "@/components/study/study-skeleton";
import { TopicForm } from "@/components/study/topic-form";
import { isStudyCategory, type StudyCategory } from "@/lib/study/catalog";
import { requireStudyPage } from "@/lib/study/page-access";

export const metadata: Metadata = {
  title: "Nuevo tema",
};

type NuevoTemaPageProps = {
  searchParams: Promise<{ categoria?: string | string[] }>;
};

export default function NuevoTemaPage({ searchParams }: NuevoTemaPageProps) {
  return (
    <main className="flex flex-1 flex-col gap-5 px-5 pt-2 pb-6">
      <StudyPageHeader
        backHref="/estudio?tab=biblioteca"
        backLabel="Volver a la biblioteca"
        eyebrow="Biblioteca de temas"
        title="Nuevo tema"
        description="Guarda un tema con enlaces oficiales de jw.org y tus propias notas para la familia."
      />
      <Suspense
        fallback={<StudySkeleton message="Cargando el formulario del tema…" />}
      >
        <NuevoTemaContent searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function NuevoTemaContent({ searchParams }: NuevoTemaPageProps) {
  await requireStudyPage("editor");
  const params = await searchParams;
  const rawCategory = Array.isArray(params.categoria)
    ? params.categoria[0]
    : params.categoria;
  const defaultCategory: StudyCategory =
    rawCategory && isStudyCategory(rawCategory) ? rawCategory : "cualidades";

  return (
    <TopicForm
      mode="create"
      defaultCategory={defaultCategory}
      cancelHref="/estudio?tab=biblioteca"
    />
  );
}
