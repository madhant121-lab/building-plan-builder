import FloorManagement from "@/features/floors/components/floor-management";

export default async function BuildingFloorsPage({
  params,
}: {
  params: Promise<{ buildingId: string }>;
}) {
  const { buildingId } = await params;
  return <FloorManagement buildingId={buildingId} />;
}
