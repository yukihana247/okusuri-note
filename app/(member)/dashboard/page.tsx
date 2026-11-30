import type { Metadata } from "next"
import { DashboardView } from "@/components/care/dashboard-view"

export const metadata: Metadata = {
  title: "ホーム",
}

export default function DashboardPage() {
  return <DashboardView />
}