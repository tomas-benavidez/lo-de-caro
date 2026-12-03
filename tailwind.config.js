/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        marca: {
          canela: "#A6613A",      // Madera de canela - Marrón cálido
          canelaClaro: "#D98E62", // Canela claro AA para fondos oscuros
          beige: "#F8F7E1",       // Beige - Tono claro de fondo
          tomate: "#C13828",      // Mermelada de tomate - Rojo intenso
          tomateClaro: "#F06454", // Tomate claro AA para fondos oscuros
          otono: "#E56B31",       // Hoja de otoño - Naranja cálido
          lima: "#C0D873",        // Crema de lima - Verde suave y fresco
          oscuroFondo: "#181513", // Fondo cálido obrador oscuro
          oscuroCard: "#24201D",  // Superficie de tarjeta en modo oscuro
          oscuroInput: "#1A1715", // Superficie de input en modo oscuro
          oscuroBorde: "#3A332E", // Borde cálido sutil en modo oscuro
        },
      },
      fontFamily: {
        sans: ["Montserrat", "ui-sans-serif", "system-ui", "sans-serif"],
        titular: ["Rubik", "Berlinsans", "Montserrat", "sans-serif"],
        display: ["Rubik", "Montserrat", "sans-serif"],
        subtitulo: ["Bumbbled", "Montserrat", "sans-serif"],
      },
      keyframes: {
        "fade-in": {
          "0%": { opacity: "0" },
          "100%": { opacity: "1" },
        },
      },
      animation: {
        "fade-in": "fade-in 0.15s ease-out",
      },
    },
  },
  plugins: [],
};
