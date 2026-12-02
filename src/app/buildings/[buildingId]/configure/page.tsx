import BuildingConfigurationForm from "@/features/buildings/components/building-configuration-form";

export default async function ConfigureBuildingPage({
  params,
}: {
  params: Promise<{ buildingId: string }>;
}) {
  const { buildingId } = await params;
  return <BuildingConfigurationForm buildingId={buildingId} />;
}
