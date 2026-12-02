import FloorEditor from "@/features/editor/components/floor-editor";

export default async function FloorEditorPage({
  params,
}: {
  params: Promise<{ buildingId: string; floorId: string }>;
}) {
  const { buildingId, floorId } = await params;
  return <FloorEditor buildingId={buildingId} floorId={floorId} />;
}
