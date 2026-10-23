type NumberedContract = {
  kind: 'furniture' | 'services' | 'mattress';
  number: string;
};

export function contractBaseFromNumber(contract: NumberedContract) {
  if (contract.kind === 'services') {
    return contract.number.replace(/(?:\/ЮР)?\/У$/u, '');
  }
  if (contract.kind === 'mattress') {
    return contract.number.replace(/\/М-\d+$/u, '');
  }
  return contract.number.replace(/(?:\/Р|\/ЮР)$/u, '');
}

export function contractBaseNumber(contracts: NumberedContract[]) {
  const contract =
    contracts.find(({ kind }) => kind === 'furniture') ??
    contracts.find(({ kind }) => kind === 'services') ??
    contracts.find(({ kind }) => kind === 'mattress');
  if (!contract) throw new Error('Order has no contracts.');
  return contractBaseFromNumber(contract);
}
