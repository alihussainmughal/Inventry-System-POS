export const APP_NAME = 'Auto Zone';
// Existing shops keep their database and account. Replace only the old default name.
export const displayShopName = (name: string) =>
  /^motor\s*&\s*co\.?$/i.test(name.trim()) ? APP_NAME : name;
