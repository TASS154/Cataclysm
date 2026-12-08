import React from "react";
import SectionsPage from "../components/SectionsPage";
import { system } from "../systems";

export default function RulesPage() {
  return <SectionsPage doc={system.rules} />;
}
