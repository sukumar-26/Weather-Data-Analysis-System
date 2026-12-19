import React from "react";
import ReactDOM from "react-dom/client";
import "@fontsource-variable/dm-sans";
import "@fontsource-variable/manrope";
import { TravelApp } from "./travel/TravelApp";
import "./travel/travel.css";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode><TravelApp /></React.StrictMode>,
);
