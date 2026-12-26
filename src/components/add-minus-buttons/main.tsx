import { Button } from "@chakra-ui/react"

type AddMinusButtonsProps = {
  onAddClick: () => void;
  onMinusClick: () => void;
}

// @spec SHELL-CTRL-001, SHELL-CTRL-002
export const AddMinusButtons = ({ onAddClick, onMinusClick }: AddMinusButtonsProps) => {
  return (
    <>
      <Button variant="outline" onClick={onAddClick}>+</Button>
      <Button variant="outline" onClick={onMinusClick}>−</Button>
    </>
  )
}
