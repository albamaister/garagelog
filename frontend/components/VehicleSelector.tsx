import React, { useState } from 'react';
import {
  StyleSheet,
  View,
  Text,
  Pressable,
  ScrollView,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { ChevronDown, Check, Pencil, Trash2, Plus, Lock } from 'lucide-react-native';
import { theme } from '@/constants/theme';
import { useApp } from '@/context/AppContext';
import { UnauthorizedError } from '@/service/api';
import { Vehicle } from '@/types';
import { AppModal } from './AppModal';
import { VehicleFormModal } from './VehicleFormModal';

// Only one modal may be visible at a time, so a single state drives all of them
type ModalState = 'none' | 'selector' | 'create' | 'edit';

export function VehicleSelector() {
  const {
    t,
    vehicles,
    selectedVehicle,
    selectVehicle,
    removeVehicle,
    distanceUnit,
    canAddVehicle,
    openPaywall,
  } = useApp();
  const [modal, setModal] = useState<ModalState>('none');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const editingVehicle = vehicles.find(v => v.id === editingId) ?? null;
  const busy = deletingId !== null;

  const openSelector = () => {
    setErrorMsg(null);
    setModal('selector');
  };

  const closeModal = () => {
    setModal('none');
    setEditingId(null);
  };

  const handleSelect = (vehicle: Vehicle) => {
    selectVehicle(vehicle.id);
    closeModal();
  };

  const handleAdd = () => {
    if (!canAddVehicle) {
      // Close the sheet first so two modals are never open at once
      closeModal();
      openPaywall('vehicles');
      return;
    }
    setModal('create');
  };

  const handleEdit = (vehicle: Vehicle) => {
    setEditingId(vehicle.id);
    setModal('edit');
  };

  const performDelete = async (vehicle: Vehicle) => {
    setDeletingId(vehicle.id);
    setErrorMsg(null);
    try {
      await removeVehicle(vehicle.id);
      // Nothing left to pick from: close the sheet instead of showing an empty list
      if (vehicles.length <= 1) closeModal();
    } catch (error) {
      if (error instanceof UnauthorizedError) return;
      setErrorMsg(t.vehicles.deleteFailed);
    } finally {
      setDeletingId(null);
    }
  };

  const handleDelete = (vehicle: Vehicle) => {
    Alert.alert(t.vehicles.deleteConfirmTitle, t.vehicles.deleteConfirmMessage, [
      { text: t.vehicles.cancelAction, style: 'cancel' },
      {
        text: t.vehicles.deleteAction,
        style: 'destructive',
        onPress: () => void performDelete(vehicle),
      },
    ]);
  };

  return (
    <>
      <Pressable style={styles.selector} onPress={openSelector}>
        <Text style={styles.emoji}>{selectedVehicle?.emoji ?? '🚗'}</Text>
        <View style={styles.info}>
          <Text style={styles.name} numberOfLines={1}>
            {selectedVehicle?.name ?? t.home.selectVehicle}
          </Text>
          {Boolean(selectedVehicle?.plate) && (
            <Text style={styles.plate}>{selectedVehicle?.plate}</Text>
          )}
        </View>
        <ChevronDown color={theme.colors.gray400} size={18} strokeWidth={2} />
      </Pressable>

      <AppModal
        visible={modal === 'selector'}
        onClose={closeModal}
        variant="sheet"
        title={t.vehicles.myVehicles}
        disableClose={busy}
      >
        <ScrollView
          style={styles.list}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {vehicles.map((vehicle, index) => (
            <View key={vehicle.id}>
              {index > 0 && <View style={styles.separator} />}
              <VehicleRow
                vehicle={vehicle}
                unit={vehicle.distanceUnit ?? distanceUnit}
                isSelected={vehicle.id === selectedVehicle?.id}
                deleting={deletingId === vehicle.id}
                disabled={busy}
                editLabel={t.vehicles.editVehicle}
                deleteLabel={t.vehicles.deleteVehicle}
                onSelect={() => handleSelect(vehicle)}
                onEdit={() => handleEdit(vehicle)}
                onDelete={() => handleDelete(vehicle)}
              />
            </View>
          ))}
        </ScrollView>

        {errorMsg && <Text style={styles.errorText}>{errorMsg}</Text>}

        <Pressable
          style={[styles.addButton, busy && styles.disabled]}
          onPress={handleAdd}
          disabled={busy}
        >
          <Plus color={theme.colors.white} size={18} strokeWidth={2.5} />
          <Text style={styles.addText}>{t.vehicles.addVehicle}</Text>
          {!canAddVehicle && (
            <Lock color={theme.colors.accent[400]} size={14} strokeWidth={2.4} />
          )}
        </Pressable>
      </AppModal>

      <VehicleFormModal
        visible={modal === 'create' || modal === 'edit'}
        mode={modal === 'edit' ? 'edit' : 'create'}
        vehicle={editingVehicle}
        onClose={closeModal}
      />
    </>
  );
}

function VehicleRow({
  vehicle,
  unit,
  isSelected,
  deleting,
  disabled,
  editLabel,
  deleteLabel,
  onSelect,
  onEdit,
  onDelete,
}: {
  vehicle: Vehicle;
  unit: string;
  isSelected: boolean;
  deleting: boolean;
  disabled: boolean;
  editLabel: string;
  deleteLabel: string;
  onSelect: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  return (
    <View style={styles.row}>
      <Pressable
        style={styles.rowMain}
        onPress={onSelect}
        disabled={disabled}
      >
        <Text style={styles.rowEmoji}>{vehicle.emoji}</Text>
        <View style={styles.rowInfo}>
          <Text style={styles.rowName} numberOfLines={1}>
            {vehicle.name}
          </Text>
          <Text style={styles.rowModel} numberOfLines={1}>
            {`${vehicle.year} · ${vehicle.mileage.toLocaleString()} ${unit}`}
          </Text>
        </View>
        {isSelected && (
          <Check color={theme.colors.primary[500]} size={20} strokeWidth={2.5} />
        )}
      </Pressable>

      <Pressable
        style={styles.iconButton}
        onPress={onEdit}
        disabled={disabled}
        hitSlop={6}
        accessibilityRole="button"
        accessibilityLabel={editLabel}
      >
        <Pencil color={theme.colors.gray500} size={16} strokeWidth={2} />
      </Pressable>
      <Pressable
        style={styles.iconButton}
        onPress={onDelete}
        disabled={disabled}
        hitSlop={6}
        accessibilityRole="button"
        accessibilityLabel={deleteLabel}
      >
        {deleting ? (
          <ActivityIndicator color={theme.colors.error} size="small" />
        ) : (
          <Trash2 color={theme.colors.error} size={16} strokeWidth={2} />
        )}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  selector: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
    backgroundColor: theme.colors.white,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
    borderRadius: theme.radius.lg,
    ...theme.shadows.sm,
  },
  emoji: {
    fontSize: 20,
  },
  info: {
    gap: 1,
    flexShrink: 1,
  },
  name: {
    fontFamily: theme.typography.fontFamily.semibold,
    fontSize: theme.typography.fontSize.sm,
    color: theme.colors.gray900,
  },
  plate: {
    fontFamily: theme.typography.fontFamily.regular,
    fontSize: theme.typography.fontSize.xs,
    color: theme.colors.gray500,
  },
  list: {
    flexGrow: 0,
    flexShrink: 1,
    marginBottom: theme.spacing.md,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.xs,
    paddingVertical: theme.spacing.sm,
  },
  rowMain: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.md,
  },
  rowEmoji: {
    fontSize: 28,
  },
  rowInfo: {
    flex: 1,
    gap: 2,
  },
  rowName: {
    fontFamily: theme.typography.fontFamily.semibold,
    fontSize: theme.typography.fontSize.md,
    color: theme.colors.gray900,
  },
  rowModel: {
    fontFamily: theme.typography.fontFamily.regular,
    fontSize: theme.typography.fontSize.sm,
    color: theme.colors.gray500,
  },
  iconButton: {
    width: 36,
    height: 36,
    borderRadius: theme.radius.full,
    backgroundColor: theme.colors.gray100,
    alignItems: 'center',
    justifyContent: 'center',
  },
  separator: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: theme.colors.gray200,
  },
  errorText: {
    fontFamily: theme.typography.fontFamily.medium,
    fontSize: theme.typography.fontSize.xs,
    color: theme.colors.error,
    marginBottom: theme.spacing.md,
  },
  addButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: theme.spacing.sm,
    paddingVertical: theme.spacing.md,
    borderRadius: theme.radius.md,
    backgroundColor: theme.colors.primary[500],
  },
  disabled: {
    opacity: 0.6,
  },
  addText: {
    fontFamily: theme.typography.fontFamily.semibold,
    fontSize: theme.typography.fontSize.md,
    color: theme.colors.white,
  },
});
