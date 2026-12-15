import React, { useState } from 'react';
import { StyleSheet, View, Text, Pressable, Modal, FlatList } from 'react-native';
import { ChevronDown, Check } from 'lucide-react-native';
import { theme } from '@/constants/theme';
import { useApp } from '@/context/AppContext';
import { Vehicle } from '@/types';

export function VehicleSelector() {
  const { vehicles, selectedVehicle, selectVehicle } = useApp();
  const [open, setOpen] = useState(false);

  return (
    <>
      <Pressable style={styles.selector} onPress={() => setOpen(true)}>
        <Text style={styles.emoji}>{selectedVehicle?.emoji}</Text>
        <View style={styles.info}>
          <Text style={styles.name} numberOfLines={1}>
            {selectedVehicle?.name}
          </Text>
          {Boolean(selectedVehicle?.plate) && (
            <Text style={styles.plate}>{selectedVehicle?.plate}</Text>
          )}
        </View>
        <ChevronDown color={theme.colors.gray400} size={18} strokeWidth={2} />
      </Pressable>

      <Modal
        visible={open}
        transparent
        animationType="slide"
        onRequestClose={() => setOpen(false)}
      >
        <Pressable style={styles.backdrop} onPress={() => setOpen(false)}>
          <Pressable style={styles.sheet} onPress={e => e.stopPropagation()}>
            <View style={styles.handle} />
            <FlatList
              data={vehicles}
              keyExtractor={item => item.id}
              renderItem={({ item }) => (
                <VehicleRow
                  vehicle={item}
                  isSelected={item.id === selectedVehicle?.id}
                  onSelect={() => {
                    selectVehicle(item.id);
                    setOpen(false);
                  }}
                />
              )}
              ItemSeparatorComponent={() => <View style={styles.separator} />}
            />
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

function VehicleRow({
  vehicle,
  isSelected,
  onSelect,
}: {
  vehicle: Vehicle;
  isSelected: boolean;
  onSelect: () => void;
}) {
  return (
    <Pressable style={styles.row} onPress={onSelect}>
      <Text style={styles.rowEmoji}>{vehicle.emoji}</Text>
      <View style={styles.rowInfo}>
        <Text style={styles.rowName}>{vehicle.name}</Text>
        <Text style={styles.rowModel}>{vehicle.model}</Text>
      </View>
      {isSelected && (
        <Check color={theme.colors.primary[500]} size={20} strokeWidth={2.5} />
      )}
    </Pressable>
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
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: theme.colors.overlay,
  },
  sheet: {
    backgroundColor: theme.colors.white,
    borderTopLeftRadius: theme.radius.xl,
    borderTopRightRadius: theme.radius.xl,
    paddingBottom: theme.spacing.xxl,
    ...theme.shadows.lg,
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: theme.radius.full,
    backgroundColor: theme.colors.gray300,
    alignSelf: 'center',
    marginTop: theme.spacing.sm,
    marginBottom: theme.spacing.md,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: theme.spacing.md,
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
  separator: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: theme.colors.gray200,
    marginHorizontal: theme.spacing.lg,
  },
});