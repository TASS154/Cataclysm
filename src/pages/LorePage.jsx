import React from "react";
import SectionsPage from "../components/SectionsPage";
import { system } from "../systems";

export default function LorePage() {
  return <SectionsPage doc={system.lore} />;
}
