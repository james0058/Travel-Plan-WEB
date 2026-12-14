import JoinTripClient from "@/components/trip/JoinTripClient";

export function generateStaticParams() {
  return [
    { code: "PUFFY26" },
    { code: "SUNNY77" },
    { code: "PAI2026" },
    { code: "invite" },
  ];
}

export default function JoinTripPage() {
  return <JoinTripClient />;
}
