import React from 'react';

export interface BotonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variante?: 'primario' | 'secundario' | 'peligro' | 'tomate' | 'cancelar';
  tamano?: 'chico' | 'mediano' | 'grande';
  children: React.ReactNode;
}

/**
 * Componente Botón con los 5 estados obligatorios de UI:
 * 1. Default (reposo)
 * 2. Hover (hover:...)
 * 3. Active (active:...)
 * 4. Focus (:focus-visible con anillo de alto contraste, 100% accesible)
 * 5. Disabled (disabled:...)
 */
export const Boton = React.forwardRef<HTMLButtonElement, BotonProps>(
  (
    {
      variante = 'primario',
      tamano = 'mediano',
      disabled = false,
      className = '',
      children,
      ...props
    },
    ref
  ) => {
    const estilosBase =
      'inline-flex items-center justify-center font-semibold rounded-lg transition-all duration-150 select-none ' +
      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 ' +
      'focus-visible:ring-offset-marca-beige dark:focus-visible:ring-offset-[#181513] ' +
      'disabled:opacity-50 disabled:cursor-not-allowed disabled:pointer-events-none active:scale-[0.98]';

    const estilosVariante = {
      primario:
        'bg-marca-canela text-white hover:bg-[#8e5230] active:bg-[#7b4629] dark:bg-marca-canela dark:hover:bg-[#b86f44] dark:active:bg-[#8e5230] focus-visible:ring-marca-canela dark:focus-visible:ring-marca-canelaClaro shadow-sm',
      secundario:
        'bg-transparent text-marca-canela dark:text-marca-canelaClaro border-2 border-marca-canela dark:border-marca-canelaClaro hover:bg-marca-canela/10 dark:hover:bg-marca-canelaClaro/15 active:bg-marca-canela/20 dark:active:bg-marca-canelaClaro/25 focus-visible:ring-marca-canela dark:focus-visible:ring-marca-canelaClaro',
      peligro:
        'bg-marca-tomate text-white hover:bg-[#a62f22] active:bg-[#8f281d] dark:hover:bg-[#d64332] dark:active:bg-[#a62f22] focus-visible:ring-marca-tomate dark:focus-visible:ring-marca-tomateClaro shadow-sm',
      tomate:
        'bg-marca-tomate text-white font-bold hover:bg-[#a62f22] active:bg-[#8f281d] dark:hover:bg-[#d64332] dark:active:bg-[#a62f22] focus-visible:ring-marca-tomate dark:focus-visible:ring-marca-tomateClaro shadow-md rounded-xl',
      cancelar:
        'bg-white dark:bg-[#24201D] text-stone-800 dark:text-[#F5F2E4] border border-stone-300 dark:border-[#4A413B] hover:bg-stone-50 dark:hover:bg-[#2F2A26] hover:text-stone-900 dark:hover:text-white active:bg-stone-100 dark:active:bg-[#3A332E] focus-visible:ring-marca-canela dark:focus-visible:ring-marca-canelaClaro rounded-xl shadow-sm',
    };

    const estilosTamano = {
      chico: 'px-3 py-1.5 text-xs',
      mediano: 'px-4 py-2.5 text-sm',
      grande: 'px-6 py-3.5 text-base',
    };

    return (
      <button
        ref={ref}
        disabled={disabled}
        className={`${estilosBase} ${estilosVariante[variante]} ${estilosTamano[tamano]} ${className}`}
        {...props}
      >
        {children}
      </button>
    );
  }
);

Boton.displayName = 'Boton';
