"use client";
import React, { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { getCookie } from "cookies-next";
import { authGetFetch } from "@/helpers/server-fetch.helper";
import { toast } from "react-toastify";
import { normalizeCups, getCupsError, CUPS_LENGTH } from "@/helpers/validation.helper";
import { MAX_UPLOAD_BYTES, oversizedFilesMessage, MAX_UPLOAD_MB } from "@/helpers/upload.helper";

export default function CreateContractForm({
  contractType,
  companies,
  onContractUpdate,
  initialData,
}) {
  // Hidrata el estado interno desde initialData en el primer montaje.
  // Cuando el padre restaura un borrador, fuerza el remount con un key nuevo
  // para que este inicializador vuelva a correr con los datos restaurados.
  const [isSelected, setIsSelected] = useState(() => Boolean(initialData?.isSelected));
  const [selectedDocumentation, setSelectedDocumentation] = useState([]);
  const [selectedFiles, setSelectedFiles] = useState({
    Luz: [],
    Gas: [],
  });

  // Si la tarifa restaurada es 3.0 o 6.1, el selector de tipo arranca en ese valor.
  const initialRateType = useMemo(() => {
    if (contractType !== "Luz") return "";
    const powers = initialData?.contractedPowers;
    if (Array.isArray(powers) && powers.filter((p) => Number(p) > 0).length > 2) {
      return "3.0";
    }
    return "2.0";
  }, [contractType, initialData]);

  const [contractState, setContractState] = useState(() => ({
    rates: {},
    filteredRates: [],
    selectedTypeForContracts: {
      Luz: contractType === "Luz" ? initialRateType : "2.0",
      Gas: "",
    },
  }));

  const [formData, setFormData] = useState(() => {
    const powers = Array.isArray(initialData?.contractedPowers)
      ? initialData.contractedPowers.map((p) => (typeof p === "string" ? parseFloat(p.replace(",", ".")) || 0 : Number(p) || 0))
      : Array(6).fill(0);
    return {
      type: contractType,
      isDraft: true,
      contractedPowers: powers.length === 6 ? powers : [...powers, ...Array(6 - powers.length).fill(0)].slice(0, 6),
      companyId: initialData?.companyId ?? "",
      rateId: initialData?.rateId ?? "",
      cups: initialData?.cups ?? "",
      rateName: initialData?.rateName ?? "",
      extraInfo: initialData?.extraInfo ?? "",
      maintenance: initialData?.maintenance ?? false,
      electronicBill: initialData?.electronicBill ?? true,
      virtualBat: initialData?.virtualBat ?? false,
      solarPlates: initialData?.solarPlates ?? false,
      product: initialData?.product ?? "",
      selectedFiles: [],
      isSelected: Boolean(initialData?.isSelected),
    };
  });

  // Estado para mantener los valores de texto de las potencias mientras se escribe
  const [powerInputs, setPowerInputs] = useState(() => {
    const powers = Array.isArray(initialData?.contractedPowers) ? initialData.contractedPowers : [];
    return Array.from({ length: 6 }).map((_, i) => {
      const p = powers[i];
      const num = typeof p === "string" ? parseFloat(p.replace(",", ".")) : Number(p);
      if (!num || Number.isNaN(num)) return "";
      return String(num).replace(".", ",");
    });
  });

  // Ref para rastrear el valor más reciente de isSelected sin causar re-renders
  const isSelectedRef = useRef(Boolean(initialData?.isSelected));

  // Ref para evitar que el useEffect que filtra rates resetee rateId en el
  // montaje inicial o cuando llegan async las rates. Sólo debe resetear cuando
  // companyId cambia realmente (acción del usuario).
  const prevCompanyIdRef = useRef(initialData?.companyId ?? "");

  // Actualizar ref cuando cambia isSelected
  useEffect(() => {
    isSelectedRef.current = isSelected;
  }, [isSelected]);


  const getRates = useCallback(async () => {
    const jwtToken = getCookie("factura-token");

    try {
      const response = await authGetFetch(`rates/group/company-name?serviceType=${contractType}`, jwtToken);
      if (response.ok) {
        const ratesData = await response.json();
        setContractState((prev) => ({ ...prev, rates: ratesData }));
      } else {
        alert("Error al cargar las tarifas disponibles");
      }
    } catch (error) {
      console.error("Error al obtener las tarifas:", error);
    }
  }, [contractType]);

  useEffect(() => {
    getRates();
  }, [getRates]);

  useEffect(() => {
    if (!formData.companyId || !contractState.rates) return;

    const selectedCompany = companies.find(
      (company) => company.id == formData.companyId
    );

    if (selectedCompany && contractState.rates[selectedCompany.name]) {
      const companyRates = contractState.rates[selectedCompany.name];
      const filtered = contractType === "Gas"
        ? companyRates
        : companyRates.filter(
            (rate) => rate.type === contractState.selectedTypeForContracts[contractType]
          );
      setContractState((prev) => ({ ...prev, filteredRates: filtered }));
    } else {
      setContractState((prev) => ({ ...prev, filteredRates: [] }));
    }

    // Sólo resetear rateId cuando companyId cambia por acción del usuario.
    // Evita borrar la tarifa al hidratar desde initialData (borrador restaurado)
    // o al llegar async las rates / companies.
    if (prevCompanyIdRef.current !== formData.companyId) {
      prevCompanyIdRef.current = formData.companyId;
      setFormData((prevFormData) => ({
        ...prevFormData,
        rateId: "",
      }));
    }
  }, [
    formData.companyId,
    contractState.rates,
    contractState.selectedTypeForContracts,
    contractType,
    companies,
  ]);

  // Sincronizar powerInputs cuando cambian contractedPowers
  // Preserva el texto que está escribiendo el usuario (p.ej. "3,") si ya
  // representa el mismo número, evitando que la coma final se borre.
  useEffect(() => {
    setPowerInputs((prev) =>
      formData.contractedPowers.map((p, i) => {
        const current = prev[i] ?? "";
        const parsed = parseFloat(current.replace(",", "."));
        if (!Number.isNaN(parsed) && parsed === p) return current;
        if (current === "" && p === 0) return "";
        return p === 0 ? "" : String(p).replace(".", ",");
      })
    );
  }, [formData.contractedPowers]);

  // Mantener al padre sincronizado con cualquier cambio interno de formData
  // (p.ej. el reset de rateId al cambiar de compañía), no solo con los que
  // pasan por handleChange. Sin esto el borrador guardaba valores viejos.
  // Se usa un ref al callback: el padre lo recrea en cada render y depender de
  // él provocaría un bucle (padre actualiza → nuevo callback → efecto → ...).
  const onContractUpdateRef = useRef(onContractUpdate);
  onContractUpdateRef.current = onContractUpdate;
  useEffect(() => {
    if (isSelectedRef.current) {
      onContractUpdateRef.current({ ...formData, isSelected: true });
    }
  }, [formData]);

  // Propagar formData al padre cuando isSelected cambia a true
  useEffect(() => {
    if (isSelected) {
      onContractUpdate({ ...formData, isSelected: true });
    }
    // Solo cuando isSelected cambia
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSelected]);

  const handleChange = (e) => {
    const { name, type, checked } = e.target;
    const value = name === "cups" ? normalizeCups(e.target.value) : e.target.value;

    setFormData((prevFormData) => {
      const updatedFormData = {
        ...prevFormData,
        [name]: type === "checkbox" ? checked : value,
        selectedFiles: selectedFiles[contractType],
      };


      if (name === "rateId") {
        const selectedRate = contractState.filteredRates.find(
          (rate) => rate.id === (isNaN(value) ? value : Number(value))
        );
        setSelectedDocumentation(selectedRate?.documentation || []);
      }

      return updatedFormData;
    });
  };

  const handleIsSelectedChange = (e) => {
    // Solo toggle si el click fue directamente en este div, no en un hijo
    // Esto previene que clicks en selects/inputs/botones dentro del formulario
    // activen/desactiven la selección del contrato
    if (e.target !== e.currentTarget) return;

    const newIsSelected = !isSelectedRef.current;
    setIsSelected(newIsSelected);

    setFormData((prevFormData) => ({
      ...prevFormData,
      isSelected: newIsSelected,
    }));
    // Avisar al padre fuera del updater de estado (React no permite actualizar
    // otro componente durante el render). Al seleccionar, el efecto de
    // sincronización ya envía los datos; al deseleccionar se avisa aquí.
    if (!newIsSelected) {
      onContractUpdate({ ...formData, isSelected: false });
    }
  };

  const handleDeleteFile = (contractType, fileName) => {
    const updatedFiles = {
      ...selectedFiles,
      [contractType]: selectedFiles[contractType].filter(
        (file) => file.name !== fileName
      ),
    };

    setSelectedFiles(updatedFiles);
    setFormData((prevFormData) => ({
      ...prevFormData,
      selectedFiles: updatedFiles[contractType],
    }));
  };

  const cupsError = getCupsError(formData.cups);

  const contractIcon = contractType === "Luz" ? "bolt" : "local_fire_department";
  const contractColor = contractType === "Luz" ? "yellow" : "orange";

  return (
    <div
      className={`neumorphic-card p-6 transition-all cursor-pointer ${
        isSelected ? "ring-2 ring-primary" : ""
      }`}
      onClick={handleIsSelectedChange}
    >
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <div className={`w-12 h-12 rounded-full flex items-center justify-center shadow-neumorphic-light-lg dark:shadow-neumorphic-dark-lg bg-${contractColor}-500 bg-opacity-10`}>
            <span className={`material-icons-outlined text-2xl text-${contractColor}-500`}>{contractIcon}</span>
          </div>
          <div>
            <h3 className="text-lg font-bold text-slate-800 dark:text-slate-100">
              {contractType === "Luz" ? "Contrato Luz" : "Contrato Gas"}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {contractType === "Luz" ? "Electricidad" : "Gas natural"}
            </p>
          </div>
        </div>

      </div>

      {isSelected && (
        <div className="space-y-6">
          {/* Product (Gas only) */}
          {contractType === "Gas" && (
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2" htmlFor="product">
                Producto *
              </label>
              <div className="neumorphic-card-inset rounded-lg">
                <select
                  id="product"
                  name="product"
                  value={formData.product}
                  onChange={handleChange}
                  className="w-full bg-transparent border-none focus:ring-0 px-4 py-3 text-slate-800 dark:text-slate-200"
                  required
                >
                  <option value="" disabled>
                    Selecciona un producto
                  </option>
                  {["RL1", "RL2", "RL3", "RL4", "RL5", "RL6"].map((product) => (
                    <option key={product} value={product}>
                      {product}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {/* Rate Type Selection (Solo para Luz) */}
          {contractType === "Luz" && (
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-3">
                Tipo de Tarifa
              </label>
              <div className="flex gap-3">
                {["2.0", "3.0", "6.1"].map((option) => (
                  <button
                    key={option}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();

                      const newSelectedTypeForContracts = {
                        ...contractState.selectedTypeForContracts,
                        [contractType]: option,
                      };

                      setContractState((prev) => ({
                        ...prev,
                        selectedTypeForContracts: newSelectedTypeForContracts,
                      }));

                      setFormData((prevFormData) => {
                        const selectedCompany = companies.find(
                          (company) => company.id == prevFormData.companyId
                        );

                        let updatedFormData = { ...prevFormData };

                        if (
                          selectedCompany &&
                          contractState.rates[selectedCompany.name]
                        ) {
                          const filtered = contractState.rates[
                            selectedCompany.name
                          ].filter((rate) => rate.type === option);

                          setContractState((prev) => ({
                            ...prev,
                            filteredRates: filtered,
                          }));

                          updatedFormData = {
                            ...updatedFormData,
                            rateId: filtered[0]?.id || "",
                          };
                        }

                        const updatedPowers =
                          option === "2.0"
                            ? updatedFormData.contractedPowers.slice(0, 2)
                            : updatedFormData.contractedPowers;

                        updatedFormData = {
                          ...updatedFormData,
                          contractedPowers: updatedPowers,
                        };

                        // Notificar al padre

                        return updatedFormData;
                      });
                    }}
                    className={`px-4 py-2 rounded-lg font-medium transition-all ${
                      contractState.selectedTypeForContracts[contractType] === option
                        ? "neumorphic-button active text-primary"
                        : "neumorphic-button text-slate-600 dark:text-slate-400"
                    }`}
                  >
                    {option}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Company Select */}
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2" htmlFor="companyId">
              Compañía *
            </label>
            <div className="neumorphic-card-inset rounded-lg">
              <select
                id="companyId"
                name="companyId"
                value={formData.companyId}
                onChange={handleChange}
                className="w-full bg-transparent border-none focus:ring-0 px-4 py-3 text-slate-800 dark:text-slate-200"
                required
              >
                <option value="" disabled>
                  Selecciona una compañía
                </option>
                {companies
                  .filter((company) => {
                    const companyRates = contractState.rates[company.name];
                    const hasRates = Array.isArray(companyRates) && companyRates.length > 0;
                    return hasRates;
                  })
                  .map((company) => (
                    <option key={company.id} value={company.id}>
                      {company.name}
                    </option>
                  ))}
              </select>
            </div>
          </div>

          {/* CUPS */}
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2" htmlFor="cups">
              CUPS *
            </label>
            <input
              type="text"
              id="cups"
              name="cups"
              className={`w-full neumorphic-card-inset px-4 py-3 rounded-lg border-none focus:outline-none bg-transparent text-slate-800 dark:text-slate-200 uppercase ${
                cupsError ? "ring-2 ring-red-500" : ""
              }`}
              value={formData.cups}
              onChange={handleChange}
              required
              aria-invalid={Boolean(cupsError)}
              aria-describedby="cups-help"
              placeholder="ES0000000000000000XX"
            />
            <p
              id="cups-help"
              className={`mt-1 text-xs ${cupsError ? "text-red-500" : "text-slate-500 dark:text-slate-400"}`}
            >
              {cupsError || `${(formData.cups || "").length}/${CUPS_LENGTH} caracteres`}
            </p>
          </div>

          {/* Rate Select */}
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2" htmlFor="rateId">
              Tarifa *
            </label>
            <div className="neumorphic-card-inset rounded-lg">
              <select
                id="rateId"
                name="rateId"
                value={formData.rateId}
                onChange={handleChange}
                className="w-full bg-transparent border-none focus:ring-0 px-4 py-3 text-slate-800 dark:text-slate-200"
                required
              >
                <option value="" disabled>
                  Elige la tarifa
                </option>
                {contractState.filteredRates.map((rate) => (
                  <option key={rate.id} value={rate.id}>
                    {rate.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Contracted Powers (Luz only) */}
          {contractType === "Luz" && (
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">
                Potencias Contratadas (kW)
              </label>
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                {Array.from({
                  length:
                    contractState.selectedTypeForContracts[contractType] === "2.0"
                      ? 2
                      : 6,
                }).map((_, index) => (
                  <div key={index}>
                    <input
                      type="text"
                      inputMode="decimal"
                      name={`powerSlot${index + 1}`}
                      value={powerInputs[index]}
                      onChange={(e) => {
                        e.stopPropagation();

                        // Reemplazar punto por coma automáticamente
                        let inputValue = e.target.value.replace(/\./g, ",");

                        // Solo permitir números y una coma
                        inputValue = inputValue.replace(/[^0-9,]/g, "");

                        // Evitar múltiples comas
                        const parts = inputValue.split(",");
                        if (parts.length > 2) {
                          inputValue = parts[0] + "," + parts.slice(1).join("");
                        }

                        // Actualizar el estado del input de texto
                        const updatedInputs = [...powerInputs];
                        updatedInputs[index] = inputValue;
                        setPowerInputs(updatedInputs);

                        // Convertir coma a punto para el parseFloat interno
                        const numericValue = parseFloat(inputValue.replace(",", ".")) || 0;

                        setFormData((prevFormData) => {
                          const updatedPowers = [...prevFormData.contractedPowers];
                          updatedPowers[index] = numericValue;

                          const updatedFormData = {
                            ...prevFormData,
                            contractedPowers: updatedPowers,
                          };

                          // Notificar al padre

                          return updatedFormData;
                        });
                      }}
                      className="w-full neumorphic-card-inset px-3 py-2 rounded-lg text-center border-none focus:outline-none bg-transparent text-slate-800 dark:text-slate-200"
                      placeholder={`P${index + 1}`}
                      disabled={
                        contractState.selectedTypeForContracts[contractType] ===
                          "2.0" && index > 1
                      }
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Solar Plates (Luz only) */}
          {contractType === "Luz" && (
            <div className="neumorphic-card-inset p-4 rounded-lg">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <span className="material-icons-outlined text-yellow-500">solar_power</span>
                  <span className="text-sm font-medium text-slate-700 dark:text-slate-300">Placas Solares</span>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    id="solarPlates"
                    name="solarPlates"
                    checked={formData.solarPlates}
                    onChange={(e) => {
                      setFormData((prevFormData) => {
                        const updatedFormData = {
                          ...prevFormData,
                          solarPlates: e.target.checked,
                          virtualBat: !e.target.checked ? false : prevFormData.virtualBat,
                        };


                        return updatedFormData;
                      });
                    }}
                    className="absolute opacity-0 w-0 h-0 peer"
                  />
                  <div className="w-11 h-6 bg-slate-300 peer-focus:outline-none rounded-full peer dark:bg-slate-600 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-slate-600 peer-checked:bg-primary"></div>
                </label>
              </div>

              {formData.solarPlates && (
                <div className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-700">
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">
                    BAT Virtual
                  </label>
                  <div className="flex gap-3">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setFormData((prevFormData) => {
                          const updatedFormData = { ...prevFormData, virtualBat: true };
                          return updatedFormData;
                        });
                      }}
                      className={`flex-1 px-4 py-2 rounded-lg font-medium transition-all ${
                        formData.virtualBat
                          ? "neumorphic-button active text-primary"
                          : "neumorphic-button text-slate-600 dark:text-slate-400"
                      }`}
                    >
                      Sí
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setFormData((prevFormData) => {
                          const updatedFormData = { ...prevFormData, virtualBat: false };
                          return updatedFormData;
                        });
                      }}
                      className={`flex-1 px-4 py-2 rounded-lg font-medium transition-all ${
                        !formData.virtualBat
                          ? "neumorphic-button active text-primary"
                          : "neumorphic-button text-slate-600 dark:text-slate-400"
                      }`}
                    >
                      No
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Maintenance & Electronic Bill */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2" htmlFor="maintenance">
                Mantenimiento
              </label>
              <div className="neumorphic-card-inset rounded-lg">
                <select
                  id="maintenance"
                  name="maintenance"
                  value={formData.maintenance}
                  onChange={(e) => {
                    setFormData((prevFormData) => {
                      const updatedFormData = {
                        ...prevFormData,
                        maintenance: e.target.value === "true",
                      };


                      return updatedFormData;
                    });
                  }}
                  className="w-full bg-transparent border-none focus:ring-0 px-4 py-3 text-slate-800 dark:text-slate-200"
                  required
                >
                  <option value="true">Sí</option>
                  <option value="false">No</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2" htmlFor="electronicBill">
                Factura Electrónica
              </label>
              <div className="neumorphic-card-inset rounded-lg">
                <select
                  id="electronicBill"
                  name="electronicBill"
                  value={formData.electronicBill}
                  onChange={(e) => {
                    setFormData((prevFormData) => {
                      const updatedFormData = {
                        ...prevFormData,
                        electronicBill: e.target.value === "true",
                      };


                      return updatedFormData;
                    });
                  }}
                  className="w-full bg-transparent border-none focus:ring-0 px-4 py-3 text-slate-800 dark:text-slate-200"
                  required
                >
                  <option value="true">Sí</option>
                  <option value="false">No</option>
                </select>
              </div>
            </div>
          </div>

          {/* Observations */}
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2" htmlFor="extraInfo">
              Observaciones
            </label>
            <textarea
              id="extraInfo"
              name="extraInfo"
              rows="3"
              className="w-full neumorphic-card-inset px-4 py-3 rounded-lg border-none focus:outline-none bg-transparent text-slate-800 dark:text-slate-200"
              value={formData.extraInfo}
              onChange={handleChange}
              placeholder="Notas adicionales..."
            />
          </div>

          {/* Documentation */}
          {selectedDocumentation.length > 0 && (
            <div className="neumorphic-card-inset p-4 rounded-lg">
              <h4 className="font-semibold text-slate-800 dark:text-slate-200 mb-3 flex items-center gap-2">
                <span className="material-icons-outlined text-primary">description</span>
                Documentación necesaria
              </h4>
              <p className="text-xs text-slate-500 dark:text-slate-400 -mt-2 mb-3">
                Tamaño máximo por archivo: {MAX_UPLOAD_MB} MB
              </p>
              <div className="space-y-3">
                {selectedDocumentation.map((item, index) => (
                  <div key={index} className="flex items-center justify-between p-3 rounded-lg bg-background-light dark:bg-background-dark">
                    <span className="text-sm text-slate-700 dark:text-slate-300">{item}</span>
                    <label
                      htmlFor={`file-${contractType}-${index}`}
                      className="px-4 py-2 rounded-lg bg-primary text-white text-sm font-medium cursor-pointer hover:bg-primary/90 transition-colors"
                    >
                      Seleccionar
                      <input
                        type="file"
                        id={`file-${contractType}-${index}`}
                        onChange={(e) => {
                          e.stopPropagation();
                          const file = e.target.files[0];
                          if (!file) return;
                          if (file.size > MAX_UPLOAD_BYTES) {
                            toast.error(oversizedFilesMessage([file]));
                            e.target.value = "";
                            return;
                          }

                          const updatedFiles = {
                            ...selectedFiles,
                            [contractType]: [
                              ...selectedFiles[contractType],
                              { name: file.name, file },
                            ],
                          };

                          setSelectedFiles(updatedFiles);

                          setFormData((prevFormData) => {
                            const updatedFormData = {
                              ...prevFormData,
                              selectedFiles: updatedFiles[contractType],
                            };


                            return updatedFormData;
                          });
                        }}
                        className="hidden"
                      />
                    </label>
                  </div>
                ))}
              </div>

              {/* Selected Files List */}
              {selectedFiles[contractType]?.length > 0 && (
                <div className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-700">
                  <p className="text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">Archivos seleccionados:</p>
                  <div className="space-y-2">
                    {selectedFiles[contractType].map((fileObj, fileIndex) => (
                      <div
                        key={fileIndex}
                        className="flex items-center justify-between p-2 rounded-lg bg-background-light dark:bg-background-dark"
                      >
                        <div className="flex items-center gap-2">
                          <span className="material-icons-outlined text-slate-500 text-sm">attach_file</span>
                          <span className="text-sm text-slate-700 dark:text-slate-300">{fileObj.name}</span>
                          <span className="text-xs text-slate-500">
                            ({(fileObj.file.size / 1024).toFixed(2)} KB)
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteFile(contractType, fileObj.name);
                          }}
                          className="w-8 h-8 rounded-full neumorphic-button flex items-center justify-center text-red-500 hover:text-red-600 transition-colors"
                          aria-label="Eliminar archivo"
                        >
                          <span className="material-icons-outlined text-sm">delete</span>
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}