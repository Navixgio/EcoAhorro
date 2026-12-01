(function () {
  "use strict";

  // Configuración inicial y tarifas referenciales
  const TarifaSolesPorKwh = 0.78;
  const FactorCo2PorKwh = 0.42;
  const ClaveAlmacenamiento = "eco_ahorro_estado_v1";

  const EstadoInicial = {
    Usuario: {
      SesionIniciada: false,
      Nombre: "Invitado",
      Correo: ""
    },
    PeriodoSeleccionado: "hoy",
    FiltroHabitacion: "Todas",
    TramasActivas: false,
    TamanoTexto: "mediano",
    NotificacionesActivas: true,
    MinutosEvitados: 265,
    HorarioConcentracion: {
      Activo: false,
      Inicio: "08:30",
      Fin: "18:00"
    },
    ListaDispositivos: [
      {
        Id: "disp-1",
        Nombre: "Laptop de estudio",
        Watts: 65,
        HorasDiarias: 7,
        Icono: "laptop",
        Habitacion: "Oficina",
        FrecuenciaUso: "Uso constante",
        Encendido: true
      },
      {
        Id: "disp-2",
        Nombre: "Monitor externo 24 pulgadas",
        Watts: 40,
        HorasDiarias: 6,
        Icono: "monitor",
        Habitacion: "Oficina",
        FrecuenciaUso: "Uso constante",
        Encendido: true
      },
      {
        Id: "disp-3",
        Nombre: "Router Wi-Fi hogar",
        Watts: 18,
        HorasDiarias: 24,
        Icono: "router",
        Habitacion: "Sala",
        FrecuenciaUso: "Siempre conectado",
        Encendido: true
      },
      {
        Id: "disp-4",
        Nombre: "Lámpara de escritorio LED",
        Watts: 14,
        HorasDiarias: 4,
        Icono: "lampara",
        Habitacion: "Dormitorio",
        FrecuenciaUso: "Uso ocasional",
        Encendido: false
      }
    ],
    ListaAlertas: [
      {
        Id: "alerta-1",
        IdDispositivo: "disp-2",
        Minutos: 30,
        Tipo: "Inactividad prolongada"
      },
      {
        Id: "alerta-2",
        IdDispositivo: "disp-1",
        Minutos: 60,
        Tipo: "Cierre de jornada"
      }
    ]
  };

  let EstadoActual = CargarEstado();
  let AlertaPushActiva = null;
  let AccionConfirmacionPendiente = null;

  // Persistencia local en el navegador
  function CargarEstado() {
    try {
      const DatosGuardados = localStorage.getItem(ClaveAlmacenamiento);
      if (DatosGuardados) {
        return Object.assign({}, EstadoInicial, JSON.parse(DatosGuardados));
      }
    } catch (ErrorLectura) {
      console.warn("No se pudo leer el almacenamiento local:", ErrorLectura);
    }
    return JSON.parse(JSON.stringify(EstadoInicial));
  }

  function GuardarEstado() {
    try {
      localStorage.setItem(ClaveAlmacenamiento, JSON.stringify(EstadoActual));
    } catch (ErrorGuardado) {
      console.warn("No se pudo guardar en el almacenamiento local:", ErrorGuardado);
    }
  }

  // Utilidades de cálculo y formato
  function ObtenerIconoSvg(ClaveIcono) {
    const MapaIconos = {
      laptop: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M2 20h20"/></svg>',
      monitor: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4"/></svg>',
      router: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="14" width="20" height="6" rx="2"/><path d="M6 14V9M18 14V9M9 6a5 5 0 0 1 6 0"/></svg>',
      celular: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="6" y="2" width="12" height="20" rx="2"/><line x1="12" y1="18" x2="12.01" y2="18"/></svg>',
      lampara: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 18h6M10 22h4M12 2a7 7 0 0 0-4 12.7V17h8v-2.3A7 7 0 0 0 12 2z"/></svg>',
      televisor: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="7" width="20" height="13" rx="2"/><polyline points="17 2 12 7 7 2"/></svg>',
      ventilador: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2"/><path d="M12 3v7M21 12h-7M12 21v-7M3 12h7"/></svg>',
      electrodomestico: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="4" y="2" width="16" height="20" rx="2"/><line x1="4" y1="10" x2="20" y2="10"/></svg>'
    };
    return MapaIconos[ClaveIcono] || MapaIconos.electrodomestico;
  }

  function FormatearDuracion(MinutosTotales) {
    const Horas = Math.floor(MinutosTotales / 60);
    const Minutos = MinutosTotales % 60;
    return Horas + " h " + (Minutos < 10 ? "0" : "") + Minutos + " min";
  }

  function ObtenerMultiplicadorPeriodo() {
    if (EstadoActual.PeriodoSeleccionado === "semana") return 7;
    if (EstadoActual.PeriodoSeleccionado === "mes") return 30;
    return 1;
  }

  function ObtenerTituloPeriodo() {
    if (EstadoActual.PeriodoSeleccionado === "semana") return "Semana";
    if (EstadoActual.PeriodoSeleccionado === "mes") return "Mes";
    return "Hoy";
  }

  function CalcularKwhDispositivo(Dispositivo) {
    const FactorActividad = Dispositivo.Encendido ? 1 : 0.12;
    const KwhDiario = (Dispositivo.Watts * Dispositivo.HorasDiarias * FactorActividad) / 1000;
    return KwhDiario * ObtenerMultiplicadorPeriodo();
  }

  function MostrarAviso(Mensaje) {
    const Contenedor = document.getElementById("ContenedorAvisos");
    const Aviso = document.createElement("div");
    Aviso.className = "aviso-flotante";
    Aviso.textContent = Mensaje;
    Contenedor.appendChild(Aviso);

    setTimeout(function () {
      Aviso.remove();
    }, 3800);
  }

  // Actualización general de la interfaz
  function ActualizarInterfaz() {
    AplicarAccesibilidad();
    RenderizarCuenta();
    RenderizarDashboard();
    RenderizarDispositivos();
    RenderizarAlertas();
    RenderizarImpacto();
    GuardarEstado();
  }

  // Controles de accesibilidad visual
  function AplicarAccesibilidad() {
    document.body.classList.toggle("tramas-activas", EstadoActual.TramasActivas);
    document.documentElement.setAttribute("data-tamano-texto", EstadoActual.TamanoTexto);

    const BotonTramas = document.getElementById("BotonAlternarTramas");
    const TextoEstado = document.getElementById("TextoEstadoTramas");
    const CasillaTramas = document.getElementById("CasillaTramasAjustes");
    const CasillaNotificaciones = document.getElementById("CasillaNotificacionesAjustes");

    BotonTramas.setAttribute("aria-pressed", String(EstadoActual.TramasActivas));
    TextoEstado.textContent = EstadoActual.TramasActivas ? "Activadas" : "Desactivadas";
    CasillaTramas.checked = EstadoActual.TramasActivas;
    CasillaNotificaciones.checked = EstadoActual.NotificacionesActivas;

    document.querySelectorAll(".boton-texto").forEach(function (Boton) {
      const Activo = Boton.dataset.tamano === EstadoActual.TamanoTexto;
      Boton.classList.toggle("esta-activo", Activo);
      Boton.setAttribute("aria-pressed", String(Activo));
    });

    document.querySelectorAll(".boton-opcion-tamano").forEach(function (Boton) {
      Boton.classList.toggle("esta-activo", Boton.dataset.tamano === EstadoActual.TamanoTexto);
    });
  }

  // Gestión de cuenta de usuario
  function RenderizarCuenta() {
    const ZonaCabecera = document.getElementById("ZonaCuentaCabecera");
    const TarjetaAjustes = document.getElementById("TarjetaCuentaAjustes");

    if (EstadoActual.Usuario.SesionIniciada) {
      ZonaCabecera.innerHTML =
        '<button type="button" class="boton boton--borde boton--pequeno" id="BotonSalirCabecera">' +
        'Hola, ' + EscaparTexto(EstadoActual.Usuario.Nombre) + ' · Salir</button>';

      TarjetaAjustes.innerHTML =
        '<h4>Perfil de usuario activo</h4>' +
        '<p class="tarjeta-panel__descripcion">Sesión iniciada correctamente.</p>' +
        '<div class="tarjeta-hero__detalle" style="margin-top:1rem;">' +
        '<div class="tarjeta-hero__fila"><span>Nombre:</span><strong>' + EscaparTexto(EstadoActual.Usuario.Nombre) + '</strong></div>' +
        '<div class="tarjeta-hero__fila"><span>Correo:</span><strong>' + EscaparTexto(EstadoActual.Usuario.Correo) + '</strong></div>' +
        '</div>' +
        '<button type="button" id="BotonSalirPanel" class="boton boton--peligro boton--ancho-completo">Cerrar sesión segura</button>';

      document.getElementById("BotonSalirCabecera").addEventListener("click", SolicitarCierreSesion);
      document.getElementById("BotonSalirPanel").addEventListener("click", SolicitarCierreSesion);
    } else {
      ZonaCabecera.innerHTML =
        '<button type="button" class="boton boton--primario boton--pequeno" id="BotonIngresarCabecera">Iniciar sesión</button>';

      TarjetaAjustes.innerHTML =
        '<h4>Cuenta y sincronización</h4>' +
        '<p class="tarjeta-panel__descripcion">Actualmente exploras el simulador en modo invitado. Inicia sesión o crea un perfil para personalizar tu cuenta.</p>' +
        '<button type="button" id="BotonIngresarPanel" class="boton boton--primario boton--ancho-completo" style="margin-top:1rem;">Iniciar sesión o registrarse</button>';

      document.getElementById("BotonIngresarCabecera").addEventListener("click", function () {
        AbrirModal("ModalCuenta");
      });
      document.getElementById("BotonIngresarPanel").addEventListener("click", function () {
        AbrirModal("ModalCuenta");
      });
    }
  }

  // Panel principal (Dashboard, gráfico horario y Top 3)
  function RenderizarDashboard() {
    const Multiplicador = ObtenerMultiplicadorPeriodo();
    const TotalKwh = EstadoActual.ListaDispositivos.reduce(function (Acumulado, Dispositivo) {
      return Acumulado + CalcularKwhDispositivo(Dispositivo);
    }, 0);

    const TotalSoles = TotalKwh * TarifaSolesPorKwh;
    const WattsActivos = EstadoActual.ListaDispositivos.reduce(function (Acumulado, Dispositivo) {
      return Acumulado + (Dispositivo.Encendido ? Dispositivo.Watts : 0);
    }, 0);

    document.getElementById("EtiquetaPeriodo").textContent = ObtenerTituloPeriodo();
    document.getElementById("WattsActivosTexto").textContent = WattsActivos + " W activos ahora";
    document.getElementById("TotalKwhTexto").textContent = TotalKwh.toFixed(2) + " kWh";
    document.getElementById("TotalSolesTexto").textContent = "S/ " + TotalSoles.toFixed(2);
    document.getElementById("TiempoEvitadoTexto").textContent = FormatearDuracion(EstadoActual.MinutosEvitados);

    document.getElementById("HeroKwh").textContent = TotalKwh.toFixed(2) + " kWh";
    document.getElementById("HeroSoles").textContent = "S/ " + TotalSoles.toFixed(2);
    document.getElementById("HeroTiempoAhorrado").textContent = FormatearDuracion(EstadoActual.MinutosEvitados);

    const EquivalenteDiario = TotalKwh / Multiplicador;
    let ClaseNivel = "etiqueta-estado--bajo";
    let TextoNivel = "Nivel bajo · Consumo controlado";
    let TextoHero = "Consumo bajo";

    if (EquivalenteDiario > 3.5) {
      ClaseNivel = "etiqueta-estado--alto";
      TextoNivel = "Nivel alto · Revisa equipos activos";
      TextoHero = "Consumo alto";
    } else if (EquivalenteDiario > 1.8) {
      ClaseNivel = "etiqueta-estado--medio";
      TextoNivel = "Nivel medio · Uso moderado";
      TextoHero = "Consumo medio";
    }

    document.getElementById("InsigniaNivelConsumo").innerHTML =
      '<span class="etiqueta-estado ' + ClaseNivel + '">' +
      '<span aria-hidden="true">▲</span> ' + TextoNivel + '</span>';

    const ChipHero = document.getElementById("HeroChipEstado");
    ChipHero.className = "etiqueta-estado " + ClaseNivel;
    document.getElementById("HeroTextoEstado").textContent = TextoHero;

    // Ranking Top 3 dispositivos
    const DispositivosOrdenados = EstadoActual.ListaDispositivos
      .map(function (Item) {
        return {
          Nombre: Item.Nombre,
          Kwh: CalcularKwhDispositivo(Item)
        };
      })
      .sort(function (A, B) {
        return B.Kwh - A.Kwh;
      });

    const TopTres = DispositivosOrdenados.slice(0, 3);
    const ElementoListaTop = document.getElementById("ListaTopDispositivos");

    if (TopTres.length === 0) {
      ElementoListaTop.innerHTML = '<li class="nota-vacia">Aún no has registrado dispositivos.</li>';
      document.getElementById("HeroEquipoMayor").textContent = "Sin equipos registrados";
    } else {
      document.getElementById("HeroEquipoMayor").textContent =
        TopTres[0].Nombre + " (" + TopTres[0].Kwh.toFixed(2) + " kWh)";

      ElementoListaTop.innerHTML = TopTres
        .map(function (Item, Indice) {
          const Porcentaje = TotalKwh > 0 ? Math.round((Item.Kwh / TotalKwh) * 100) : 0;
          return (
            '<li class="item-top-dispositivo">' +
            '<div class="item-top-dispositivo__izquierda">' +
            '<span class="numero-ranking">' + (Indice + 1) + '</span>' +
            '<div><strong>' + EscaparTexto(Item.Nombre) + '</strong>' +
            '<div style="font-size:0.85rem;color:#475569;">' + Porcentaje + '% del total</div></div>' +
            '</div>' +
            '<strong>' + Item.Kwh.toFixed(2) + ' kWh</strong>' +
            '</li>'
          );
        })
        .join("");
    }

    // Gráfico de barras por horario
    const FranjasHorarias = [
      { Hora: "08:00", Factor: 0.14 },
      { Hora: "11:00", Factor: 0.22 },
      { Hora: "14:00", Factor: 0.28 },
      { Hora: "17:00", Factor: 0.18 },
      { Hora: "20:00", Factor: 0.12 },
      { Hora: "23:00", Factor: 0.06 }
    ];

    const ValoresFranjas = FranjasHorarias.map(function (Franja) {
      return Number((TotalKwh * Franja.Factor).toFixed(2));
    });
    const ValorMaximo = Math.max.apply(null, ValoresFranjas.concat([0.5]));
    const ContenedorGrafico = document.getElementById("GraficoBarrasHorario");

    ContenedorGrafico.innerHTML = FranjasHorarias
      .map(function (Franja, Indice) {
        const Valor = ValoresFranjas[Indice];
        const ConsumoDiarioFranja = Valor / Multiplicador;
        let ClaseTrama = "trama-baja";
        let EtiquetaNivel = "Bajo";

        if (ConsumoDiarioFranja >= 0.7) {
          ClaseTrama = "trama-alta";
          EtiquetaNivel = "Alto";
        } else if (ConsumoDiarioFranja >= 0.35) {
          ClaseTrama = "trama-media";
          EtiquetaNivel = "Medio";
        }

        const AlturaPorcentaje = Math.max(12, Math.round((Valor / ValorMaximo) * 100));

        return (
          '<button type="button" class="columna-barra" data-hora="' + Franja.Hora +
          '" data-valor="' + Valor.toFixed(2) + '" data-nivel="' + EtiquetaNivel +
          '" aria-label="Franja ' + Franja.Hora + ': ' + Valor.toFixed(2) + ' kWh, nivel ' + EtiquetaNivel + '">' +
          '<span class="columna-barra__valor">' + Valor.toFixed(2) + '</span>' +
          '<span class="columna-barra__relleno ' + ClaseTrama + '" style="height:' + AlturaPorcentaje + '%;"></span>' +
          '<span class="columna-barra__etiqueta">' + Franja.Hora + '</span>' +
          '</button>'
        );
      })
      .join("");

    ContenedorGrafico.querySelectorAll(".columna-barra").forEach(function (Barra) {
      Barra.addEventListener("click", function () {
        document.getElementById("LecturaGrafico").textContent =
          "Franja " + Barra.dataset.hora + " hrs · Consumo estimado: " +
          Barra.dataset.valor + " kWh (Nivel " + Barra.dataset.nivel + ").";
      });
    });
  }

  // Lista de dispositivos y filtro por habitación
  function RenderizarDispositivos() {
    document.getElementById("ContadorDispositivos").textContent = String(EstadoActual.ListaDispositivos.length);

    document.querySelectorAll(".filtro-habitacion").forEach(function (BotonFiltro) {
      BotonFiltro.classList.toggle("esta-activo", BotonFiltro.dataset.habitacion === EstadoActual.FiltroHabitacion);
    });

    const DispositivosFiltrados = EstadoActual.ListaDispositivos.filter(function (Dispositivo) {
      return EstadoActual.FiltroHabitacion === "Todas" || Dispositivo.Habitacion === EstadoActual.FiltroHabitacion;
    });

    const ContenedorLista = document.getElementById("ListaDispositivos");

    if (DispositivosFiltrados.length === 0) {
      ContenedorLista.innerHTML =
        '<p class="nota-vacia">No hay dispositivos registrados en esta habitación. Usa "+ Añadir dispositivo" para agregar uno.</p>';
      return;
    }

    ContenedorLista.innerHTML = DispositivosFiltrados
      .map(function (Dispositivo) {
        const KwhDia = ((Dispositivo.Watts * Dispositivo.HorasDiarias * (Dispositivo.Encendido ? 1 : 0.12)) / 1000).toFixed(2);
        const SolesDia = (Number(KwhDia) * TarifaSolesPorKwh).toFixed(2);

        return (
          '<article class="tarjeta-dispositivo ' + (Dispositivo.Encendido ? "esta-encendido" : "") + '">' +
          '<div class="tarjeta-dispositivo__cabecera">' +
          '<div class="tarjeta-dispositivo__titulo-grupo">' +
          '<div class="caja-icono-dispositivo" aria-hidden="true">' + ObtenerIconoSvg(Dispositivo.Icono) + '</div>' +
          '<div>' +
          '<h4 class="tarjeta-dispositivo__nombre">' + EscaparTexto(Dispositivo.Nombre) + '</h4>' +
          '<p class="tarjeta-dispositivo__meta">' + EscaparTexto(Dispositivo.Habitacion) + ' · ' + EscaparTexto(Dispositivo.FrecuenciaUso) + '</p>' +
          '</div>' +
          '</div>' +
          '<button type="button" class="boton-energia ' + (Dispositivo.Encendido ? "esta-encendido" : "") +
          '" data-accion="alternar-energia" data-id="' + Dispositivo.Id + '" aria-pressed="' + String(Dispositivo.Encendido) + '">' +
          (Dispositivo.Encendido ? "● Encendido" : "○ Apagado") +
          '</button>' +
          '</div>' +
          '<div class="tarjeta-dispositivo__datos">' +
          '<span>Potencia: <strong>' + Dispositivo.Watts + ' W</strong></span>' +
          '<span>Uso: <strong>' + Dispositivo.HorasDiarias + ' h/día</strong></span>' +
          '<span>Estimado: <strong>' + KwhDia + ' kWh (S/ ' + SolesDia + ')</strong></span>' +
          '</div>' +
          '<div class="tarjeta-dispositivo__pie">' +
          '<span style="font-size:0.85rem;color:#475569;">Estado lógico en sistema</span>' +
          '<div class="tarjeta-dispositivo__acciones">' +
          '<button type="button" class="boton boton--borde boton--pequeno" data-accion="editar-dispositivo" data-id="' + Dispositivo.Id + '">Editar</button>' +
          '<button type="button" class="boton boton--fantasma boton--pequeno" data-accion="eliminar-dispositivo" data-id="' + Dispositivo.Id + '">Eliminar</button>' +
          '</div>' +
          '</div>' +
          '</article>'
        );
      })
      .join("");
  }

  // Alertas de inactividad y hábitos
  function RenderizarAlertas() {
    document.getElementById("ContadorAlertas").textContent = String(EstadoActual.ListaAlertas.length);

    const SelectorDispositivo = document.getElementById("SelectDispositivoAlerta");
    SelectorDispositivo.innerHTML = EstadoActual.ListaDispositivos
      .map(function (Dispositivo) {
        return '<option value="' + Dispositivo.Id + '">' + EscaparTexto(Dispositivo.Nombre) + ' (' + Dispositivo.Habitacion + ')</option>';
      })
      .join("");

    document.getElementById("InputHoraInicio").value = EstadoActual.HorarioConcentracion.Inicio;
    document.getElementById("InputHoraFin").value = EstadoActual.HorarioConcentracion.Fin;
    document.getElementById("CasillaConcentracionActiva").checked = EstadoActual.HorarioConcentracion.Activo;

    const ContenedorAlertas = document.getElementById("ListaAlertas");

    if (EstadoActual.ListaAlertas.length === 0) {
      ContenedorAlertas.innerHTML = '<p class="nota-vacia">No tienes reglas de alerta configuradas todavía.</p>';
      return;
    }

    ContenedorAlertas.innerHTML = EstadoActual.ListaAlertas
      .map(function (Regla) {
        const Dispositivo = EstadoActual.ListaDispositivos.find(function (Item) {
          return Item.Id === Regla.IdDispositivo;
        });
        const NombreEquipo = Dispositivo ? Dispositivo.Nombre : "Dispositivo eliminado";

        return (
          '<div class="tarjeta-regla-alerta">' +
          '<div class="tarjeta-regla-alerta__info">' +
          '<strong>' + EscaparTexto(NombreEquipo) + ' — Límite: ' + Regla.Minutos + ' min</strong>' +
          '<span>Regla: ' + EscaparTexto(Regla.Tipo) + ' · Estado: Activa</span>' +
          '</div>' +
          '<div class="tarjeta-regla-alerta__acciones">' +
          '<button type="button" class="boton boton--secundario boton--pequeno" data-accion="probar-alerta" data-id="' + Regla.Id + '">Probar alerta ahora</button>' +
          '<button type="button" class="boton boton--fantasma boton--pequeno" data-accion="eliminar-alerta" data-id="' + Regla.Id + '">Eliminar</button>' +
          '</div>' +
          '</div>'
        );
      })
      .join("");
  }

  // Impacto ambiental y evolución mensual
  function RenderizarImpacto() {
    const KwhEvitados = (EstadoActual.MinutosEvitados / 60) * 0.18 + 14.5;
    const KilogramosCo2 = KwhEvitados * FactorCo2PorKwh;
    const SolesAhorrados = KwhEvitados * TarifaSolesPorKwh;
    const ArbolesEquivalentes = Math.max(1, Math.round(KilogramosCo2 / 1.8));

    document.getElementById("ImpactoCo2Texto").textContent = KilogramosCo2.toFixed(2) + " kg CO₂";
    document.getElementById("ImpactoSolesMesTexto").textContent = "S/ " + SolesAhorrados.toFixed(2);
    document.getElementById("ImpactoArbolesTexto").textContent =
      "Equivale aproximadamente al trabajo de absorción de " + ArbolesEquivalentes + " árbol(es) joven(es) durante un mes.";

    const DatosMeses = [
      { Mes: "Julio", Kwh: 118, Trama: "trama-alta", Nivel: "Alto" },
      { Mes: "Agosto", Kwh: 106, Trama: "trama-media", Nivel: "Medio" },
      { Mes: "Septiembre", Kwh: 94, Trama: "trama-media", Nivel: "Medio" },
      { Mes: "Octubre", Kwh: 82, Trama: "trama-baja", Nivel: "Bajo" }
    ];

    const GraficoMensual = document.getElementById("GraficoBarrasMensual");
    GraficoMensual.innerHTML = DatosMeses
      .map(function (Registro) {
        const Porcentaje = Math.round((Registro.Kwh / 130) * 100);
        return (
          '<div class="columna-barra">' +
          '<span class="columna-barra__valor">' + Registro.Kwh + ' kWh (' + Registro.Nivel + ')</span>' +
          '<div class="columna-barra__relleno ' + Registro.Trama + '" style="height:' + Porcentaje + '%;max-width:64px;"></div>' +
          '<span class="columna-barra__etiqueta">' + Registro.Mes + '</span>' +
          '</div>'
        );
      })
      .join("");
  }

  // Eventos de botones y formularios
  function RegistrarEventos() {
    const BotonMenu = document.getElementById("BotonMenuMovil");
    const MenuNav = document.getElementById("MenuPrincipal");

    BotonMenu.addEventListener("click", function () {
      const EstaAbierto = MenuNav.classList.toggle("esta-abierto");
      BotonMenu.setAttribute("aria-expanded", String(EstaAbierto));
    });

    // Cambio de pestañas
    document.querySelectorAll(".pestana-app").forEach(function (Pestana) {
      Pestana.addEventListener("click", function () {
        const IdPanelDestino = Pestana.getAttribute("aria-controls");
        document.querySelectorAll(".pestana-app").forEach(function (Item) {
          Item.classList.remove("esta-activa");
          Item.setAttribute("aria-selected", "false");
        });
        document.querySelectorAll(".panel-app").forEach(function (Panel) {
          Panel.classList.remove("esta-activa");
          Panel.hidden = true;
        });
        Pestana.classList.add("esta-activa");
        Pestana.setAttribute("aria-selected", "true");
        const PanelDestino = document.getElementById(IdPanelDestino);
        PanelDestino.classList.add("esta-activa");
        PanelDestino.hidden = false;
      });
    });

    // Controles de accesibilidad
    document.getElementById("BotonAlternarTramas").addEventListener("click", function () {
      EstadoActual.TramasActivas = !EstadoActual.TramasActivas;
      ActualizarInterfaz();
      MostrarAviso(EstadoActual.TramasActivas ? "Tramas gráficas activadas." : "Tramas gráficas desactivadas.");
    });

    document.getElementById("CasillaTramasAjustes").addEventListener("change", function (Evento) {
      EstadoActual.TramasActivas = Evento.target.checked;
      ActualizarInterfaz();
    });

    document.getElementById("CasillaNotificacionesAjustes").addEventListener("change", function (Evento) {
      EstadoActual.NotificacionesActivas = Evento.target.checked;
      GuardarEstado();
      MostrarAviso(EstadoActual.NotificacionesActivas ? "Notificaciones emergentes activadas." : "Notificaciones silenciadas.");
    });

    document.querySelectorAll(".boton-texto, .boton-opcion-tamano").forEach(function (Boton) {
      Boton.addEventListener("click", function () {
        EstadoActual.TamanoTexto = Boton.dataset.tamano;
        ActualizarInterfaz();
      });
    });

    // Selector de periodo
    document.querySelectorAll(".boton-periodo").forEach(function (Boton) {
      Boton.addEventListener("click", function () {
        EstadoActual.PeriodoSeleccionado = Boton.dataset.periodo;
        document.querySelectorAll(".boton-periodo").forEach(function (Item) {
          const Activo = Item.dataset.periodo === EstadoActual.PeriodoSeleccionado;
          Item.classList.toggle("esta-activo", Activo);
          Item.setAttribute("aria-pressed", String(Activo));
        });
        RenderizarDashboard();
        GuardarEstado();
      });
    });

    // Filtro por habitación
    document.querySelectorAll(".filtro-habitacion").forEach(function (BotonFiltro) {
      BotonFiltro.addEventListener("click", function () {
        EstadoActual.FiltroHabitacion = BotonFiltro.dataset.habitacion;
        RenderizarDispositivos();
        GuardarEstado();
      });
    });

    // Modal añadir dispositivo
    document.getElementById("BotonAbrirNuevoDispositivo").addEventListener("click", function () {
      document.getElementById("TituloModalDispositivo").textContent = "Añadir nuevo dispositivo";
      document.getElementById("IdDispositivo").value = "";
      document.getElementById("FormularioDispositivo").reset();
      document.getElementById("ErrorFormularioDispositivo").hidden = true;
      AbrirModal("ModalDispositivo");
    });

    // Guardar dispositivo nuevo o editado
    document.getElementById("FormularioDispositivo").addEventListener("submit", function (Evento) {
      Evento.preventDefault();
      const IdExistente = document.getElementById("IdDispositivo").value;
      const Nombre = document.getElementById("NombreDispositivo").value.trim();
      const Watts = Number(document.getElementById("WattsDispositivo").value);
      const HorasDiarias = Number(document.getElementById("HorasDispositivo").value);
      const Icono = document.getElementById("IconoDispositivo").value;
      const Habitacion = document.getElementById("HabitacionDispositivo").value;
      const FrecuenciaUso = document.getElementById("FrecuenciaDispositivo").value;
      const MensajeError = document.getElementById("ErrorFormularioDispositivo");

      if (!Nombre || Watts <= 0 || HorasDiarias <= 0) {
        MensajeError.textContent = "Completa el nombre del dispositivo y valores numéricos mayores a cero.";
        MensajeError.hidden = false;
        return;
      }

      MensajeError.hidden = true;

      if (IdExistente) {
        const Indice = EstadoActual.ListaDispositivos.findIndex(function (Item) {
          return Item.Id === IdExistente;
        });
        if (Indice !== -1) {
          EstadoActual.ListaDispositivos[Indice] = Object.assign({}, EstadoActual.ListaDispositivos[Indice], {
            Nombre: Nombre,
            Watts: Watts,
            HorasDiarias: HorasDiarias,
            Icono: Icono,
            Habitacion: Habitacion,
            FrecuenciaUso: FrecuenciaUso
          });
          MostrarAviso("Dispositivo actualizado: " + Nombre);
        }
      } else {
        EstadoActual.ListaDispositivos.unshift({
          Id: "disp-" + Date.now(),
          Nombre: Nombre,
          Watts: Watts,
          HorasDiarias: HorasDiarias,
          Icono: Icono,
          Habitacion: Habitacion,
          FrecuenciaUso: FrecuenciaUso,
          Encendido: true
        });
        MostrarAviso("Dispositivo añadido: " + Nombre);
      }

      CerrarModal("ModalDispositivo");
      ActualizarInterfaz();
    });

    // Acciones en tarjetas de dispositivos
    document.getElementById("ListaDispositivos").addEventListener("click", function (Evento) {
      const Boton = Evento.target.closest("[data-accion]");
      if (!Boton) return;

      const Accion = Boton.dataset.accion;
      const IdDispositivo = Boton.dataset.id;
      const Dispositivo = EstadoActual.ListaDispositivos.find(function (Item) {
        return Item.Id === IdDispositivo;
      });
      if (!Dispositivo) return;

      if (Accion === "alternar-energia") {
        Dispositivo.Encendido = !Dispositivo.Encendido;
        if (!Dispositivo.Encendido) {
          EstadoActual.MinutosEvitados += 30;
          MostrarAviso(Dispositivo.Nombre + " apagado. Se sumaron 30 min de inactividad evitada.");
        } else {
          MostrarAviso(Dispositivo.Nombre + " marcado como encendido.");
        }
        ActualizarInterfaz();
      } else if (Accion === "editar-dispositivo") {
        document.getElementById("TituloModalDispositivo").textContent = "Editar dispositivo";
        document.getElementById("IdDispositivo").value = Dispositivo.Id;
        document.getElementById("NombreDispositivo").value = Dispositivo.Nombre;
        document.getElementById("WattsDispositivo").value = Dispositivo.Watts;
        document.getElementById("HorasDispositivo").value = Dispositivo.HorasDiarias;
        document.getElementById("IconoDispositivo").value = Dispositivo.Icono;
        document.getElementById("HabitacionDispositivo").value = Dispositivo.Habitacion;
        document.getElementById("FrecuenciaDispositivo").value = Dispositivo.FrecuenciaUso;
        document.getElementById("ErrorFormularioDispositivo").hidden = true;
        AbrirModal("ModalDispositivo");
      } else if (Accion === "eliminar-dispositivo") {
        PedirConfirmacion(
          "Eliminar dispositivo",
          "¿Seguro que deseas eliminar '" + Dispositivo.Nombre + "' de tu lista? Esta acción no se puede deshacer.",
          function () {
            EstadoActual.ListaDispositivos = EstadoActual.ListaDispositivos.filter(function (Item) {
              return Item.Id !== IdDispositivo;
            });
            EstadoActual.ListaAlertas = EstadoActual.ListaAlertas.filter(function (Regla) {
              return Regla.IdDispositivo !== IdDispositivo;
            });
            ActualizarInterfaz();
            MostrarAviso("Dispositivo eliminado correctamente.");
          }
        );
      }
    });

    // Crear regla de alerta
    document.getElementById("FormularioCrearAlerta").addEventListener("submit", function (Evento) {
      Evento.preventDefault();
      const IdDispositivo = document.getElementById("SelectDispositivoAlerta").value;
      const Minutos = Number(document.getElementById("InputMinutosAlerta").value);
      const Tipo = document.getElementById("SelectTipoAlerta").value;
      const MensajeError = document.getElementById("ErrorFormularioAlerta");

      if (!IdDispositivo || Minutos < 5) {
        MensajeError.textContent = "Selecciona un dispositivo válido y un límite de al menos 5 minutos.";
        MensajeError.hidden = false;
        return;
      }

      MensajeError.hidden = true;
      EstadoActual.ListaAlertas.unshift({
        Id: "alerta-" + Date.now(),
        IdDispositivo: IdDispositivo,
        Minutos: Minutos,
        Tipo: Tipo
      });

      ActualizarInterfaz();
      MostrarAviso("Alerta de inactividad guardada.");
    });

    // Guardar horario de concentración
    document.getElementById("FormularioHorarioConcentracion").addEventListener("submit", function (Evento) {
      Evento.preventDefault();
      const Inicio = document.getElementById("InputHoraInicio").value;
      const Fin = document.getElementById("InputHoraFin").value;
      const Activo = document.getElementById("CasillaConcentracionActiva").checked;
      const MensajeError = document.getElementById("ErrorFormularioHorario");

      if (Inicio >= Fin) {
        MensajeError.textContent = "La hora de fin debe ser posterior a la hora de inicio.";
        MensajeError.hidden = false;
        return;
      }

      MensajeError.hidden = true;
      EstadoActual.HorarioConcentracion = { Activo: Activo, Inicio: Inicio, Fin: Fin };
      GuardarEstado();
      MostrarAviso("Horario de concentración actualizado.");
    });

    // Simular o eliminar alerta
    document.getElementById("ListaAlertas").addEventListener("click", function (Evento) {
      const Boton = Evento.target.closest("[data-accion]");
      if (!Boton) return;

      const Accion = Boton.dataset.accion;
      const IdAlerta = Boton.dataset.id;
      const Regla = EstadoActual.ListaAlertas.find(function (Item) {
        return Item.Id === IdAlerta;
      });
      if (!Regla) return;

      if (Accion === "probar-alerta") {
        const Dispositivo = EstadoActual.ListaDispositivos.find(function (Item) {
          return Item.Id === Regla.IdDispositivo;
        });
        AlertaPushActiva = { Regla: Regla, Dispositivo: Dispositivo };
        document.getElementById("TituloAlertaPush").textContent =
          "¿Quieres apagar " + (Dispositivo ? Dispositivo.Nombre : "tu equipo") + "?";
        document.getElementById("CuerpoAlertaPush").textContent =
          "Se detectó inactividad tras " + Regla.Minutos + " minutos (" + Regla.Tipo +
          "). Apagarlo evitará consumo fantasma innecesario.";
        AbrirModal("ModalNotificacionPush");
      } else if (Accion === "eliminar-alerta") {
        PedirConfirmacion(
          "Eliminar regla de alerta",
          "¿Deseas borrar esta regla de monitoreo?",
          function () {
            EstadoActual.ListaAlertas = EstadoActual.ListaAlertas.filter(function (Item) {
              return Item.Id !== IdAlerta;
            });
            ActualizarInterfaz();
            MostrarAviso("Regla de alerta eliminada.");
          }
        );
      }
    });

    // Botones del modal de alerta push
    document.getElementById("BotonPushApagar").addEventListener("click", function () {
      if (AlertaPushActiva && AlertaPushActiva.Dispositivo) {
        AlertaPushActiva.Dispositivo.Encendido = false;
        EstadoActual.MinutosEvitados += AlertaPushActiva.Regla.Minutos;
        MostrarAviso(AlertaPushActiva.Dispositivo.Nombre + " apagado. Ahorro registrado.");
      }
      CerrarModal("ModalNotificacionPush");
      ActualizarInterfaz();
    });

    document.getElementById("BotonPushPosponer").addEventListener("click", function () {
      CerrarModal("ModalNotificacionPush");
      MostrarAviso("Alerta pospuesta por 30 minutos (Snooze activo).");
    });

    // Apagado general
    document.getElementById("BotonApagadoGeneral").addEventListener("click", function () {
      const CantidadActivos = EstadoActual.ListaDispositivos.filter(function (Item) {
        return Item.Encendido;
      }).length;

      if (CantidadActivos === 0) {
        MostrarAviso("Todos tus dispositivos ya se encuentran apagados.");
        return;
      }

      PedirConfirmacion(
        "¿Apagar todos los dispositivos?",
        "Se marcarán como apagados " + CantidadActivos + " equipo(s) actualmente activos y se sumará el ahorro evitado.",
        function () {
          EstadoActual.ListaDispositivos.forEach(function (Item) {
            Item.Encendido = false;
          });
          EstadoActual.MinutosEvitados += CantidadActivos * 45;
          ActualizarInterfaz();
          MostrarAviso("Apagado general completado. Todos los equipos pasaron a Off.");
        }
      );
    });

    // Simular cierre de jornada
    document.getElementById("BotonSimularCierreJornada").addEventListener("click", function () {
      const EquiposActivos = EstadoActual.ListaDispositivos.filter(function (Item) {
        return Item.Encendido;
      });

      if (EquiposActivos.length === 0) {
        MostrarAviso("Cierre de jornada: No tienes equipos encendidos pendientes.");
        return;
      }

      const NombresEquipos = EquiposActivos.map(function (Item) {
        return Item.Nombre;
      }).join(", ");

      AlertaPushActiva = { Regla: { Minutos: 60 }, Dispositivo: EquiposActivos[0] };
      document.getElementById("TituloAlertaPush").textContent = "Resumen de Cierre de Jornada";
      document.getElementById("CuerpoAlertaPush").textContent =
        "Aún tienes " + EquiposActivos.length + " equipo(s) encendido(s): " + NombresEquipos + ". ¿Deseas apagarlos?";
      AbrirModal("ModalNotificacionPush");
    });

    // Buscador de preguntas frecuentes
    document.getElementById("BuscadorFaq").addEventListener("input", function (Evento) {
      const Termino = Evento.target.value.trim().toLowerCase();
      let CantidadVisibles = 0;
      document.querySelectorAll(".item-faq").forEach(function (Item) {
        const Coincide = Item.textContent.toLowerCase().includes(Termino);
        Item.hidden = !Coincide;
        if (Coincide) CantidadVisibles++;
      });
      document.getElementById("TextoFaqVacio").hidden = CantidadVisibles > 0;
    });

    // Formulario de contacto
    document.getElementById("FormularioContacto").addEventListener("submit", function (Evento) {
      Evento.preventDefault();
      const Nombre = document.getElementById("ContactoNombre").value.trim();
      const Correo = document.getElementById("ContactoCorreo").value.trim();
      const Asunto = document.getElementById("ContactoAsunto").value.trim();
      const Mensaje = document.getElementById("ContactoMensaje").value.trim();
      const MensajeError = document.getElementById("ErrorFormularioContacto");

      if (!Nombre || !Correo.includes("@") || !Asunto || !Mensaje) {
        MensajeError.textContent = "Por favor, completa todos los campos con un correo electrónico válido.";
        MensajeError.hidden = false;
        return;
      }

      MensajeError.hidden = true;
      Evento.target.reset();
      MostrarAviso("Gracias, " + Nombre + ". Hemos recibido tu mensaje.");
    });

    // Inicio de sesión y registro
    let ModoCuenta = "login";
    const PestanaLogin = document.getElementById("PestanaLogin");
    const PestanaRegistro = document.getElementById("PestanaRegistro");
    const GrupoNombre = document.getElementById("GrupoNombreCuenta");

    PestanaLogin.addEventListener("click", function () {
      ModoCuenta = "login";
      PestanaLogin.classList.add("esta-activa");
      PestanaRegistro.classList.remove("esta-activa");
      GrupoNombre.hidden = true;
      document.getElementById("TituloModalCuenta").textContent = "Iniciar sesión en Eco-Ahorro";
      document.getElementById("BotonEnviarCuenta").textContent = "Ingresar";
    });

    PestanaRegistro.addEventListener("click", function () {
      ModoCuenta = "registro";
      PestanaRegistro.classList.add("esta-activa");
      PestanaLogin.classList.remove("esta-activa");
      GrupoNombre.hidden = false;
      document.getElementById("TituloModalCuenta").textContent = "Crear cuenta en Eco-Ahorro";
      document.getElementById("BotonEnviarCuenta").textContent = "Registrarme";
    });

    document.getElementById("FormularioCuenta").addEventListener("submit", function (Evento) {
      Evento.preventDefault();
      const NombreValor = document.getElementById("InputNombreCuenta").value.trim();
      const CorreoValor = document.getElementById("InputCorreoCuenta").value.trim();
      const ClaveValor = document.getElementById("InputClaveCuenta").value;
      const MensajeError = document.getElementById("ErrorFormularioCuenta");

      if (ModoCuenta === "registro" && !NombreValor) {
        MensajeError.textContent = "Ingresa tu nombre completo para registrarte.";
        MensajeError.hidden = false;
        return;
      }
      if (!CorreoValor.includes("@") || !CorreoValor.includes(".")) {
        MensajeError.textContent = "Por favor, ingresa un correo electrónico válido.";
        MensajeError.hidden = false;
        return;
      }
      if (ClaveValor.length < 8) {
        MensajeError.textContent = "La contraseña debe tener al menos 8 caracteres.";
        MensajeError.hidden = false;
        return;
      }

      MensajeError.hidden = true;
      EstadoActual.Usuario = {
        SesionIniciada: true,
        Nombre: ModoCuenta === "registro" ? NombreValor : CorreoValor.split("@")[0],
        Correo: CorreoValor
      };
      CerrarModal("ModalCuenta");
      ActualizarInterfaz();
      MostrarAviso("Bienvenido a Eco-Ahorro, " + EstadoActual.Usuario.Nombre + ".");
    });

    // Modal privacidad
    document.getElementById("BotonAbrirPrivacidad").addEventListener("click", function () {
      AbrirModal("ModalPrivacidad");
    });

    // Restaurar datos iniciales
    document.getElementById("BotonRestaurarDatos").addEventListener("click", function () {
      localStorage.removeItem(ClaveAlmacenamiento);
      EstadoActual = JSON.parse(JSON.stringify(EstadoInicial));
      ActualizarInterfaz();
      MostrarAviso("Datos de demostración restaurados.");
    });

    // Cierre de ventanas modales
    document.querySelectorAll("[data-cerrar-modal]").forEach(function (Boton) {
      Boton.addEventListener("click", function () {
        CerrarModal(Boton.dataset.cerrarModal);
      });
    });

    document.getElementById("BotonConfirmarAccion").addEventListener("click", function () {
      if (typeof AccionConfirmacionPendiente === "function") {
        AccionConfirmacionPendiente();
      }
      CerrarModal("ModalConfirmacion");
    });
  }

  function SolicitarCierreSesion() {
    PedirConfirmacion(
      "Cerrar sesión",
      "¿Deseas cerrar tu sesión actual? Tus dispositivos seguirán guardados localmente.",
      function () {
        EstadoActual.Usuario = { SesionIniciada: false, Nombre: "Invitado", Correo: "" };
        ActualizarInterfaz();
        MostrarAviso("Sesión cerrada de forma segura.");
      }
    );
  }

  function PedirConfirmacion(Titulo, Mensaje, AlConfirmar) {
    document.getElementById("TituloModalConfirmacion").textContent = Titulo;
    document.getElementById("CuerpoModalConfirmacion").textContent = Mensaje;
    AccionConfirmacionPendiente = AlConfirmar;
    AbrirModal("ModalConfirmacion");
  }

  function AbrirModal(IdModal) {
    const Ventana = document.getElementById(IdModal);
    if (Ventana) Ventana.hidden = false;
  }

  function CerrarModal(IdModal) {
    const Ventana = document.getElementById(IdModal);
    if (Ventana) Ventana.hidden = true;
  }

  function EscaparTexto(Texto) {
    return String(Texto)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  // Inicialización
  RegistrarEventos();
  ActualizarInterfaz();
})();